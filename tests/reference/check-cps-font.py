#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Statically check the exact UV-K10 Pro CPS 0.56 resource (.ZK) write path.

Requires dnfile and dncil, and a separately supplied official CPS assembly.
Optional APK/CMS inputs establish the scope of the inspected distribution.
No CLR, installer, vendor DLL, firmware, or Android code is executed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

ASSEMBLY_SHA256 = "79c9b3429187f7fca13cc8971d0e5fd46184f078127f149f333a267b99815132"
APK64_SHA256 = "b12adceddfe49c7df04eab3b8b6dbc336d7a6eb32a0df62bc75b7e978559d048"
CMS_INDEX_URL = "https://cms.qsfj.com/api/entries/files?filter[products]=11145&fl-language=zh"
CMS_INDEX_SHA256 = "f18aa205db2fcc9bac88db22f834d4f829d3aa5d7a5167e7cd2c2a608318eb79"


def require(value, message):
    if not value:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def check(path, apk=None, cms_index=None):
    raw = path.read_bytes()
    require(sha256(raw) == ASSEMBLY_SHA256,
            "Unsupported assembly; expected UV-K10 Pro CPS 0.56")
    import dnfile
    from dncil.cil.body import CilMethodBody
    from dncil.cil.body.reader import CilMethodBodyReaderBytes

    pe = dnfile.dnPE(data=raw)

    def body(index):
        row = pe.net.mdtables.MethodDef.rows[index - 1]
        return CilMethodBody(CilMethodBodyReaderBytes(pe.get_data(row.Rva))).instructions

    def token(instruction):
        return getattr(instruction.operand, "value", None)

    def calls(index):
        return [token(i) for i in body(index) if i.opcode.name in ("call", "callvirt")]

    def strings(index):
        return [pe.net.user_strings.get(token(i) & 0xFFFFFF).value
                for i in body(index) if i.opcode.name == "ldstr"]

    def has(index, opname, operand):
        return any(i.opcode.name == opname and
                   (token(i) if token(i) is not None else i.operand) == operand
                   for i in body(index))

    require("(*.ZK)|*.ZK" in strings(0x494), "Resource dialog extension changed")
    require(has(0x494, "ldfld", 0x0400086E), "Resource browse button route missing")
    require(has(0x498, "ldfld", 0x0400086F) and "resource" in strings(0x498),
            "Resource update button route missing")
    require(has(0x498, "stsfld", 0x04000578), "Progress mode assignment missing")
    require("resource" in strings(0x4E2) and 0x060004EA in calls(0x4E2),
            "Progress worker does not route resource mode to Resource")

    resource_calls = calls(0x4EA)
    require(all(t in resource_calls for t in (
        0x06000393, 0x0A000095, 0x0A000096, 0x0A000097, 0x0A000098,
        0x060004EC, 0x060002B9,
    )), "Resource does not directly open/read/close and send/reboot")
    require(has(0x4EA, "ldc.i4", 0x50000), "Resource destination changed")
    require(has(0x4EA, "ldc.i4", 1000), "Post-write reboot delay changed")
    firmware_parser_tokens = {0x060004A4, 0x060004E3, 0x060004E4,
                              0x060004E6, 0x060004E7}
    require(not firmware_parser_tokens.intersection(resource_calls),
            "Resource unexpectedly invokes a program-file decoder")
    allowed_resource_vendor_calls = {0x06000393, 0x060004EC, 0x060002B9, 0x060004E0}
    require(all((t >> 24) != 6 or t in allowed_resource_vendor_calls
                for t in resource_calls), "Resource has an unreviewed vendor call")
    resource = body(0x4EA)
    send_index = next(n for n, i in enumerate(resource)
                      if i.opcode.name == "call" and token(i) == 0x060004EC)
    require(resource[send_index - 1].opcode.name == "ldc.i4" and
            resource[send_index - 1].operand == 0x50000 and
            resource[send_index - 2].opcode.name == "ldloc.1",
            "Resource no longer passes the raw byte array at 0x50000")

    download = body(0x4EC)
    download_calls = calls(0x4EC)
    require(all(t in download_calls for t in (0x060002BC, 0x060002C2, 0x0A00006B)),
            "Resource downloader lost Link/Write/Array.Copy")
    require(has(0x4EC, "ldc.i4", 128), "Resource block length changed")
    require(all(any(i.opcode.name == op for i in download)
                for op in ("div", "rem", "newarr")), "128-byte round-up path missing")
    require(has(0x4EC, "ldsfld", 0x040002EC) and
            has(0x4EC, "ldsfld", 0x0400056F), "Model version comparison missing")
    require(0x060002BD not in download_calls and 0x060002BD not in resource_calls,
            "Resource path now includes memory readback; review evidence")
    link_index = next(n for n, i in enumerate(download)
                      if i.opcode.name == "call" and token(i) == 0x060002BC)
    require(download[link_index - 1].opcode.name == "ldc.i4.5", "Link count changed")
    require(has(0x4A3, "ldc.i4", 0x50000) and 0x060004A1 in calls(0x4A3),
            "Batch resource updater no longer uses the same base")

    write = body(0x2C2)
    require(has(0x2C2, "initobj", 0x02000055), "Write request is not zero-initialized")
    require(has(0x2C2, "ldc.i4", 0x02C5) and has(0x2C2, "ldc.i4", 0x02C6),
            "Write/ACK command IDs changed")
    require(has(0x2C2, "ldc.i4.s", 12) and has(0x2C2, "ldc.i4", 128),
            "Write declaration or data slot changed")
    stores = {token(i) for i in write if i.opcode.name == "stfld"}
    require(not stores.intersection({0x04000351, 0x04000352}),
            "Write now changes advance/reserved flags")
    require(0x0400034F in stores and 0x04000350 in stores and 0x04000353 in stores,
            "Address/count/session fields missing")
    require(has(0x2BD, "ldc.i4", 0x02C3), "Generic read command changed")

    # This is a bounded negative check, not a claim about every possible UI route.
    base_constant_methods = []
    inspected_il_methods = 0
    for index, row in enumerate(pe.net.mdtables.MethodDef.rows, 1):
        if not row.Rva or not row.ImplFlags.miIL:
            continue
        inspected_il_methods += 1
        if has(index, "ldc.i4", 0x50000):
            base_constant_methods.append(f"0x{0x06000000 + index:08x}")
    require(base_constant_methods == ["0x060004a3", "0x060004ea"],
            "Unexpected additional resource base reference; review it")

    method_roles = {
        0x494: "resource-file-dialog", 0x498: "resource-update-button",
        0x4E2: "progress-worker-dispatch", 0x4EA: "read-resource-file-and-send",
        0x4EC: "resource-stream-write", 0x4A3: "batch-write-dispatch",
        0x4A1: "batch-resource-stream-write", 0x2C2: "ordinary-write-request",
        0x2BD: "ordinary-read-request",
    }
    result = {
        "schema_version": 1,
        "kind": "static-CPS-resource-write-path-check",
        "target_model": "UV-K10 Pro / K8",
        "assembly_sha256": ASSEMBLY_SHA256,
        "assembly_length": len(raw),
        "vendor_code_executed": False,
        "method_namespace_note": "K7 is the namespace in this exact UV-K10 Pro assembly, not evidence of cross-model compatibility.",
        "methods": [{"role": role, "token": f"0x{0x06000000 + index:08x}",
                     "rva": f"0x{pe.net.mdtables.MethodDef.rows[index - 1].Rva:08x}"}
                    for index, role in method_roles.items()],
        "resource_file": {
            "extension": ".ZK", "ui_label": "资源文件",
            "file_bytes_are_payload": True, "base_address": "0x00050000",
            "header_or_trailer_removed_by_CPS": False,
            "fixed_length_checked_by_CPS": False,
            "file_checksum_checked_by_CPS": False,
            "raw_payload_length": None, "official_payload_sha256": None,
            "official_partition_end_exclusive": None,
            "unknowns": "No official .ZK payload obtained; actual file header contents, package size, final padding and partition end remain unverified.",
        },
        "single_device_write": {
            "block_bytes": 128, "padding": "zero to ceil(file_length / 128) * 128",
            "link_argument": 5, "model_version_equality_checked": True,
            "write_command": "0x02c5", "ack_command": "0x02c6",
            "declared_length": 12, "data_slot_bytes": 128,
            "advance_flag": 0, "reserved_flag": 0,
            "resource_specific_erase_request": False,
            "memory_readback": False,
            "post_download_delay_ms": 1000, "post_download_reboot": True,
            "reboot_note": "Resource calls Reboot after downloadFile returns, before displaying its success/failure result.",
        },
        "read_support": {
            "generic_read_command": "0x02c3",
            "resource_backup_UI_proven": False,
            "inspected_IL_method_count": inspected_il_methods,
            "methods_with_literal_0x50000": base_constant_methods,
            "scope": "The identified resource paths write external files. No resource-specific backup path or fixed resource end was established by this inspection.",
        },
        "limitations": [
            "Static IL analysis, not execution in official CPS or validation on a physical radio.",
            "The .ZK extension and raw byte stream do not authenticate the model or payload.",
            "An accessible flash backup range must not be mislabeled as the exact official font package size.",
            "Firmware high-address sector semantics are documented separately; no erase-mode bit is introduced by this CPS resource path.",
        ],
    }

    if apk:
        apk_bytes = apk.read_bytes()
        require(sha256(apk_bytes) == APK64_SHA256, "Unsupported Android sample")
        with zipfile.ZipFile(apk) as archive:
            names = archive.namelist()
            k8_bytes = archive.read("assets/flutter_assets/assets/K8.json")
            k8 = json.loads(k8_bytes)
            products = json.loads(archive.read("assets/flutter_assets/assets/products/data.json"))
            require(k8.get("deviceModel") == "K8", "Wrong Android parameter model")
            require([p.get("name") for p in products] == ["UV-K10 Pro"],
                    "Android product metadata changed")
            result["android_asset_inspection"] = {
                "apk_sha256": APK64_SHA256, "apk_length": len(apk_bytes),
                "k8_asset_sha256": sha256(k8_bytes), "device_model": "K8",
                "product_name": "UV-K10 Pro",
                "zk_assets": [n for n in names if n.lower().endswith(".zk")],
                "resource_or_font_root_group": any("resource" in x.lower() or "font" in x.lower()
                                                   for x in k8.get("root", [])),
                "scope": "APK asset inventory and exact K8 configuration only. This negative asset result is not a proof that every compiled AOT path lacks a resource updater. Flutter UI font files are not radio NOR fonts.",
            }

    if cms_index:
        cms_bytes = cms_index.read_bytes()
        require(sha256(cms_bytes) == CMS_INDEX_SHA256,
                "Official listing differs from the inspected 2026-11-29 snapshot; review it")
        response = json.loads(cms_bytes)["response"]
        entries = response["entry"]
        require(isinstance(entries, list) and len(entries) == 6,
                "Official model download listing changed; inspect it again")
        require(response["pagination"]["_total-pages"] == "1" and
                response["pagination"]["_total-entries"] == "6",
                "Official listing is incomplete")
        require(all(e["products"]["_entries"] == "11145" for e in entries),
                "Unrelated product entry in official listing")
        result["official_download_listing"] = {
            "url": CMS_INDEX_URL, "retrieved_date_utc": "2026-11-29",
            "snapshot_sha256": sha256(cms_bytes), "product_entry": "11145",
            "entries": [{"id": e["_id"], "title": e["title"]["value"],
                         "url": e["fileUrl"]["value"]} for e in entries],
            "separate_ZK_entry_observed": False,
            "scope": "Six product-linked entries in this snapshot. Contents of Chinese Baidu bundles were not accessible and are not claimed to have been inspected.",
        }
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("assembly", type=Path)
    parser.add_argument("--apk", type=Path)
    parser.add_argument("--cms-index", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        result = check(args.assembly, args.apk, args.cms_index)
        output = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if args.output:
            args.output.write_text(output, encoding="utf-8")
            print(json.dumps({"output": str(args.output), "verified": True}))
        else:
            print(output, end="")
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"error: {error}\n")


if __name__ == "__main__":
    main()
