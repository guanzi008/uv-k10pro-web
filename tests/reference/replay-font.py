#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Replay pinned stock font consumers and programming instructions offline.

The caller supplies the decoded official ENG 8.02.16 MCU image and the MIT
helpers from uv-k10pro-firmware. No vendor font data, firmware bytes, radio,
USB device, BLE connection, or filesystem font rendering is used here.
"""
import argparse
from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import struct
import sys


def run(raw, helpers):
    sys.path.insert(0, str(helpers.resolve()))
    from emulate_stock import StockEmulator, NorModel, SCRATCH_BASE
    from emulate_programming import _new, _run_parser, _attach_transport_capture, SESSION
    import programming_protocol as protocol

    def need(condition, message):
        if not condition:
            raise AssertionError(message)

    def setup():
        emulator = StockEmulator(raw)
        emulator.initialize_data()
        nor = NorModel(0x400000)
        nor.attach(emulator)
        return emulator, nor

    def digest(data):
        return hashlib.sha256(data).hexdigest()

    cases = []
    destination = SCRATCH_BASE + 0x2000
    for code, allow_del in [(0x20, 0), (0x21, 0), (0x41, 0), (0x7E, 0),
                            (0x7F, 0), (0x7F, 1), (0x80, 0), (0xA1, 0)]:
        emulator, nor = setup()
        text = bytes([code]) + (b'\xA1' if code == 0xA1 else b'') + b'\0'
        emulator.write(SCRATCH_BASE, text)
        emulator.write(destination, b'\xCC' * 256)
        # A deterministic artificial pattern, not an extracted vendor font.
        nor.data[0x56300:0x56600] = bytes((i * 29 + 17) & 255 for i in range(0x300))
        call = emulator.call(0x080142B8, (SCRATCH_BASE, destination, 0, 128),
                             stack_args=(6, 0, 0, allow_del))
        accepted = 0x21 <= code <= (0x7F if allow_del else 0x7E)
        expected_reads = []
        expected = bytearray(b'\xCC' * 256)
        if accepted:
            address = 0x56300 + (code - 0x21) * 6
            expected_reads = [{'op': 'read', 'address': address, 'length': 6}]
            expected[:6] = nor.data[address:address + 6]
        need(nor.operations == expected_reads, '6-byte ASCII read span mismatch')
        need(emulator.read(destination, 256) == expected, '6-byte ASCII copy mismatch')
        cases.append({'case': 'ascii_6byte', 'code': code, 'allow_7f': allow_del,
                      'glyph_read': accepted, 'reads': nor.operations, 'call': asdict(call)})

    for code in (0x20, 0x21, 0x41, 0x7F, 0x80, 0xA1):
        emulator, nor = setup()
        text = bytes([code]) + (b'\xA1' if code == 0xA1 else b'') + b'\0'
        emulator.write(SCRATCH_BASE, text)
        emulator.write(destination, b'\xCC' * 256)
        emulator.put_u32(0x20000010, destination)
        nor.data[0x56600:0x57000] = bytes((i * 31 + 19) & 255 for i in range(0xA00))
        call = emulator.call(0x080143B4, (SCRATCH_BASE, 0, 128, 0), stack_args=(7, 0))
        expected = bytearray(b'\xCC' * 256)
        expected_reads = []
        accepted = 0x21 <= code <= 0x7F
        if accepted:
            address = 0x56600 + (code - 0x21) * 14
            expected_reads = [{'op': 'read', 'address': address, 'length': 7},
                              {'op': 'read', 'address': address + 7, 'length': 7}]
            expected[:7] = nor.data[address:address + 7]
            expected[128:135] = nor.data[address + 7:address + 14]
        if code == 0xA1:
            # This English image fills two 16-byte strips; it does not read
            # a Chinese glyph. Do not claim a Chinese font layout from this.
            expected[:16] = b'\xFF' * 16
            expected[128:144] = b'\xFF' * 16
        need(nor.operations == expected_reads, '14-byte ASCII read span mismatch')
        need(emulator.read(destination, 256) == expected, '14-byte ASCII copy mismatch')
        cases.append({'case': 'ascii_14byte', 'code': code, 'glyph_read': accepted,
                      'chinese_placeholder': code == 0xA1,
                      'destination_strip_stride': 128,
                      'reads': nor.operations, 'call': asdict(call)})

    for code in (9, 11):
        emulator, nor = setup()
        nor.data[0xA3E00:0xA4000] = bytes((i * 37 + 23) & 255 for i in range(0x200))
        selected = min(code, 10)
        address = 0xA3E00 + selected * 26
        call = emulator.call(0x0800E9F8, (code, destination, destination + 128))
        need(nor.operations == [{'op': 'read', 'address': address, 'length': 13},
                                {'op': 'read', 'address': address + 13, 'length': 13}],
             '13-byte digit strip spans differ')
        need(emulator.read(destination, 13) == nor.data[address:address + 13], 'first digit strip differs')
        need(emulator.read(destination + 128, 13) == nor.data[address + 13:address + 26], 'second digit strip differs')
        cases.append({'case': 'digit_26byte', 'index': code, 'selected_index': selected,
                      'reads': nor.operations, 'call': asdict(call)})

    for code in (9, 11):
        emulator, nor = setup()
        emulator.write(SCRATCH_BASE, bytes([code]))
        emulator.put_u32(0x20000010, destination)
        nor.data[0xA4000:0xA4100] = bytes((i * 41 + 27) & 255 for i in range(0x100))
        selected = min(code, 10)
        address = 0xA4000 + selected * 7
        call = emulator.call(0x08014274, (1, SCRATCH_BASE, 0, 0))
        need(nor.operations == [{'op': 'read', 'address': address, 'length': 7}],
             '7-byte digit span differs')
        need(emulator.read(destination, 7) == nor.data[address:address + 7], '7-byte digit copy differs')
        cases.append({'case': 'digit_7byte', 'index': code, 'selected_index': selected,
                      'reads': nor.operations, 'call': asdict(call)})

    for function, address, args, second_delta in [
        (0x0800EFF8, 0x9C000 + 2 * 20, (2, destination, destination + 128), 300),
        (0x0800EFD0, 0x9C258 + 2 * 20, (2, destination, destination + 128), 300),
        (0x0800FCD0, 0x9C500 + 2 * 1200 + 3 * 20,
         (2, 3, destination, destination + 128), 600),
    ]:
        emulator, nor = setup()
        nor.data[0x9C000:0xA0000] = bytes((i * 43 + 29) & 255 for i in range(0x4000))
        call = emulator.call(function, args)
        need(nor.operations == [{'op': 'read', 'address': address, 'length': 16},
                                {'op': 'read', 'address': address + second_delta, 'length': 16}],
             'large display strip span differs')
        need(emulator.read(destination, 16) == nor.data[address:address + 16], 'first display strip differs')
        need(emulator.read(destination + 128, 16) == nor.data[address + second_delta:address + second_delta + 16],
             'second display strip differs')
        cases.append({'case': 'large_display_strips', 'function': f'0x{function:08x}',
                      'reads': nor.operations, 'call': asdict(call)})

    def programming_setup():
        emulator = _new(raw)
        nor = NorModel(0x400000)
        nor.attach(emulator)
        chunks, transactions = [], []
        _attach_transport_capture(emulator, chunks)
        for address, name in [(0x08006D20, 'programming_UI_noop'),
                              (0x080144B8, 'redraw_UI_noop'),
                              (0x0800F288, 'special_area_reload_noop')]:
            emulator.hook_function(address, lambda machine: 0, name=name)

        def transaction(label, body):
            chunks.clear()
            operation_start = len(nor.operations)
            wire = protocol.encode_frame(body, transport=1)
            parsed, accepted = _run_parser(emulator, wire, 1)
            need(accepted, 'stock parser rejected experiment frame')
            dispatched = emulator.call(0x08003468, (1,))
            decoded = protocol.decode_frame(b''.join(chunks), direction='response', transport=1)
            need(not decoded.crc_verified, 'USB stock response incorrectly treated as CRC verified')
            transactions.append({'name': label, 'request_body_sha256': digest(body),
                                 'response_body_sha256': digest(decoded.message.encode()),
                                 'response_checksum_status': decoded.checksum_status,
                                 'parser_instructions': parsed.instructions,
                                 'dispatcher_instructions': dispatched.instructions,
                                 'nor_operations': nor.operations[operation_start:]})
            return decoded.message

        def read(address, count):
            response = transaction('read', protocol.build_read(address, count, SESSION))
            need(response.command == protocol.READ_REPLY, 'unexpected read reply')
            need(response.payload[:8] == struct.pack('<IHH', address, count, 0), 'read response address/length differs')
            need(len(response.payload) == count + 8, 'read response data length differs')
            return response.payload[8:]

        def write(address, data):
            response = transaction('write', protocol.build_write(address, data, SESSION))
            need(response.command == protocol.WRITE_REPLY, 'unexpected write reply')
            need(response.payload == struct.pack('<I', address), 'write ACK address differs')

        return emulator, nor, transactions, read, write

    # The ASCII sector is above the handler's 0x50000 mode-selection threshold.
    sector, target = 0x56000, 0x56300
    emulator, nor, transactions, read, write = programming_setup()
    nor.data[sector - 4096:sector + 8192] = bytes((i * 17 + 7) & 255 for i in range(12288))
    before = bytes(nor.data)
    payload = b'\xA6' * 16
    write(target, payload)
    expected = bytearray(before)
    expected[target:target + len(payload)] = payload
    expected[target + len(payload):sector + 4096] = b'\xFF' * (sector + 4096 - target - len(payload))
    need(nor.data == expected, 'mode 1 partial write did not have expected trailing erase')
    cases.append({'case': 'programming_partial_high_write_erases_tail', 'sector': sector,
                  'target': target, 'length': len(payload), 'tail_erased_to': sector + 4096,
                  'full_nor_matches_expected': True, 'transactions': transactions})

    emulator, nor, transactions, read, write = programming_setup()
    nor.data[sector - 4096:sector + 8192] = bytes((i * 17 + 7) & 255 for i in range(12288))
    before = bytes(nor.data)
    backup = b''.join(read(sector + offset, 128) for offset in range(0, 4096, 128))
    need(backup == before[sector:sector + 4096], 'full sector backup differs')
    merged = bytearray(backup)
    merged[target - sector:target - sector + len(payload)] = payload
    # Deliberately write every block, including unchanged and FF blocks.
    for offset in range(0, 4096, 128):
        write(sector + offset, bytes(merged[offset:offset + 128]))
    after = b''.join(read(sector + offset, 128) for offset in range(0, 4096, 128))
    need(after == merged, 'full sector readback differs')
    expected = bytearray(before)
    expected[sector:sector + 4096] = merged
    need(nor.data == expected, 'full-chip comparison found unexpected mutation')
    cases.append({'case': 'programming_full_high_sector_backup_merge_restore_verify',
                  'sector': sector, 'target': target, 'length': len(payload),
                  'backup_sha256': digest(backup), 'readback_sha256': digest(after),
                  'full_nor_matches_expected': True, 'prefix_and_suffix_preserved': True,
                  'request_chunk_bytes': 128, 'transactions': transactions})

    emulator, nor, transactions, read, write = programming_setup()
    nor.data[sector:sector + 4096] = b'\x5A' * 4096
    before = bytes(nor.data)
    emulator.write(0x200001E0, b'\1')
    emulator.write(0x200000BB, b'\1')
    write(target, payload)
    returned = read(target, len(payload))
    need(returned == bytes(len(payload)), 'gated high read did not return zero')
    need(nor.data == before and not nor.operations, 'gated handler touched NOR')
    cases.append({'case': 'programming_gated_high_write_ack_and_zero_read', 'target': target,
                  'ack_did_not_prove_storage': True, 'zero_read_without_NOR_access': True,
                  'full_nor_unchanged': True, 'transactions': transactions})

    return {
        'schema_version': 1,
        'sample_sha256': StockEmulator(raw).sample_sha256,
        'sample': 'UV-K10 Pro K10PRO_ENG_v8.02.16 decoded MCU application',
        'cpu': 'Unicorn Cortex-M0 instruction execution',
        'research_helper_reference': 'guanzi008/uv-k10pro-firmware@e5eb633bf15a3963167e44d5440c5f0f648ec91b',
        'hardware_replacements': ['0x080195e4 NOR read', '0x08019588 NOR sector erase',
                                  '0x080197ec NOR page program', 'USB/UART output capture'],
        'explicit_nonhardware_replacements': ['0x08006d20 programming UI', '0x080144b8 redraw UI',
                                             '0x0800f288 special-area reload'],
        'programming_executed': ['0x0800e758 parser', '0x08003468 dispatcher',
                                 '0x0800320c read handler', '0x0800334c write handler',
                                 '0x08019694 RMW', '0x080197b2 page splitting', 'stock response framing'],
        'scope': 'Artificial 4 MiB NOR; actual pinned MCU instructions execute. Programming session and access flags are supplied in SRAM. No real font bytes, Chinese font renderer, radio, display, MMIO, USB enumeration, BLE transport, physical timing, interrupted-power recovery, or hardware acceptance is modeled.',
        'cases': cases, 'passed': len(cases),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stock_image', type=Path)
    parser.add_argument('--research-tools', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if not __debug__:
        parser.error('run without -O')
    report = run(args.stock_image.read_bytes(), args.research_tools)
    text = json.dumps(report, ensure_ascii=False, indent=2) + '\n'
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(text, encoding='utf-8')
        print(json.dumps({'output': str(args.output), 'passed': report['passed']}))
    else:
        print(text, end='')


if __name__ == '__main__':
    main()
