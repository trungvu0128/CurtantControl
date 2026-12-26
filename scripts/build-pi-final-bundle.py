#!/usr/bin/env python3
"""Cross-platform builder for the Pi4 Buster ARM32 final bundle and small updates."""
import argparse
import hashlib
import json
import re
import runpy
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path


def parse_version(text):
    return tuple(int(part) for part in text.split('.'))


def verify_native_compatibility(pkg_path: Path):
    required = [
        'CurtantControl', 'CurtantControl.dll', 'CurtantControl.runtimeconfig.json',
        'photobooth.json', 'libcoreclr.so', 'libSkiaSharp.so', 'libHarfBuzzSharp.so',
    ]
    for name in required:
        if not (pkg_path / name).is_file():
            raise ValueError(f'Missing required release file: {name}')

    native_files = [pkg_path / 'CurtantControl'] + sorted(pkg_path.glob('*.so'))
    for native in native_files:
        data = native.read_bytes()
        for match in re.finditer(rb'GLIBC_([0-9]+\.[0-9]+)', data):
            ver = match.group(1).decode('ascii')
            if parse_version(ver) > (2, 28):
                raise ValueError(f'{native.name} requires GLIBC_{ver} > 2.28')
        for match in re.finditer(rb'GLIBCXX_([0-9]+\.[0-9]+\.[0-9]+)', data):
            ver = match.group(1).decode('ascii')
            if parse_version(ver) > (3, 4, 25):
                raise ValueError(f'{native.name} requires GLIBCXX_{ver} > 3.4.25')

    for name in ['CurtantControl', 'libcoreclr.so', 'libSkiaSharp.so', 'libHarfBuzzSharp.so']:
        raw = (pkg_path / name).read_bytes()
        if raw[:4] != b'\x7fELF' or struct.unpack_from('<H', raw, 18)[0] != 40:
            raise ValueError(f'{name} is not an ARM32 ELF binary.')
    print(f'Verified {len(native_files)} native files (ARM32 ELF, GLIBC<=2.28, GLIBCXX<=3.4.25).')


def write_manifest(directory: Path):
    hashes = {}
    for entry in sorted(p for p in directory.rglob('*') if p.is_file() and p.name != 'SHA256SUMS.json'):
        rel = entry.relative_to(directory).as_posix()
        hashes[rel] = hashlib.sha256(entry.read_bytes()).hexdigest()
    (directory / 'SHA256SUMS.json').write_text(json.dumps(hashes, indent=2), encoding='utf-8')


def assemble_final_bundle(repo: Path, version: str, pkg_path: Path, compat_bundle: Path | None):
    if not re.fullmatch(r'\d+\.\d+\.\d+', version):
        raise ValueError('Version must use MAJOR.MINOR.PATCH.')
    full_ver = f'{version}-buster'
    verify_native_compatibility(pkg_path)

    bundle_name = f'CurtantControl-Final-v{version}-pi-buster-arm'
    bundle_path = repo / 'artifacts/bundles' / bundle_name
    archive_path = Path(f'{bundle_path}.tar.gz')
    if bundle_path.exists():
        shutil.rmtree(bundle_path)
    if archive_path.exists():
        archive_path.unlink()

    payload = bundle_path / 'payloads/buster-arm'
    payload.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(pkg_path, payload)

    docs_dir = payload / 'docs'
    docs_dir.mkdir(parents=True, exist_ok=True)
    for name in ['PHOTOBOOTH_UI.md', 'RELAY_CONTROL.md', 'RAZR_MODES.md']:
        shutil.copy2(repo / 'docs' / name, docs_dir / name)

    readme = (repo / 'packaging/raspberry-pi/README-buster.md').read_text(encoding='utf-8')
    readme = readme.replace('@VERSION@', full_ver).replace('@ARCH@', 'linux-arm').replace('@BITS@', '32')
    (payload / 'README.md').write_text(readme, encoding='utf-8')

    start_sh = (repo / 'packaging/raspberry-pi/start.sh').read_text(encoding='utf-8').replace('\r\n', '\n').replace('@BITS@', '32')
    (payload / 'start.sh').write_text(start_sh, encoding='utf-8')

    for name in ['install-shortcut.py', 'curtant-control.svg', 'diagnose.sh', 'apply-update.py']:
        txt = (repo / 'packaging/raspberry-pi' / name).read_text(encoding='utf-8').replace('\r\n', '\n')
        (payload / name).write_text(txt, encoding='utf-8')
    (payload / 'VERSION.txt').write_text(f'{full_ver}\n', encoding='utf-8')

    profile_path = repo / 'packaging/bundle/photobooth.default.json'
    profile_text = profile_path.read_text(encoding='utf-8').replace('\r\n', '\n')
    profile = json.loads(profile_text)
    pins = profile['BcmPinsByChannel']
    if len(pins) != 8 or len(set(pins)) != 8 or any(p < 0 or p > 27 for p in pins) or profile['ActiveLow'] is None:
        raise ValueError('Invalid supplied device relay profile.')
    order = profile['CurtainOrderFrontToBack']
    if sorted(order) != [1, 2, 3, 4]:
        raise ValueError('Invalid relay layer profile.')
    (payload / 'photobooth.json').write_text(profile_text, encoding='utf-8')

    pal_path = payload / 'colors.json'
    pal = json.loads(pal_path.read_text(encoding='utf-8-sig'))
    pal['RelayOrderFrontToBack'] = order
    pal_path.write_text(json.dumps(pal, indent=2) + '\n', encoding='utf-8')

    if compat_bundle is not None:
        for fname in ['colors.defaults.json', 'colors.json']:
            old_f = compat_bundle / 'payloads/buster-arm' / fname
            new_f = payload / fname
            if old_f.is_file() and new_f.is_file():
                if json.loads(old_f.read_text(encoding='utf-8-sig')) == json.loads(new_f.read_text(encoding='utf-8-sig')):
                    shutil.copy2(old_f, new_f)

    for fname in ['install.sh', 'setup.py', 'legacy_kiosk.py', 'rollback.sh']:
        txt = (repo / 'packaging/bundle' / fname).read_text(encoding='utf-8').replace('\r\n', '\n')
        (bundle_path / fname).write_text(txt, encoding='utf-8')
    shutil.copy2(repo / 'packaging/raspberry-pi/rollback.py', bundle_path / 'rollback.py')

    kc = bundle_path / 'keycheck'
    kc.mkdir(parents=True, exist_ok=True)
    for fname in ['key_check_new.py', 'configure_autostart.py', 'keycheck.service', 'override.conf', 'install.sh', 'README.md', 'HUONG-DAN.txt']:
        txt = (repo / 'packaging/raspberry-pi/keycheck' / fname).read_text(encoding='utf-8').replace('\r\n', '\n')
        (kc / fname).write_text(txt, encoding='utf-8')
    shutil.copy2(repo / 'packaging/raspberry-pi/keycheck/123click-logo.png', kc / '123click-logo.png')

    guide = (repo / 'packaging/bundle/FINAL-PI.md').read_text(encoding='utf-8').replace('{{VERSION}}', version).replace('\r\n', '\n')
    (bundle_path / 'HUONG-DAN.md').write_text(guide, encoding='utf-8')
    (bundle_path / 'README.md').write_text(guide, encoding='utf-8')
    (bundle_path / 'VERSION.txt').write_text(f'{version}\n', encoding='utf-8')

    subprocess.run([sys.executable, str(repo / 'scripts/stamp-update-worker.py'), str(bundle_path)], check=True)
    write_manifest(payload)
    write_manifest(kc)
    write_manifest(bundle_path)

    subprocess.run(['tar', '-czf', str(archive_path), '-C', str(bundle_path.parent), bundle_path.name], check=True)
    digest = hashlib.sha256(archive_path.read_bytes()).hexdigest()
    Path(f'{archive_path}.sha256').write_text(f'{digest}  {archive_path.name}\n', encoding='utf-8')
    print(f'Final bundle: {archive_path} ({archive_path.stat().st_size} bytes, sha256={digest})')
    return bundle_path, archive_path


def verify_small_upgrade(repo: Path, baseline_bundle: Path, small_zip: Path, target_version: str):
    worker = runpy.run_path(str(baseline_bundle / 'payloads/buster-arm/apply-update.py'))
    with tempfile.TemporaryDirectory() as tmp:
        app_copy = Path(tmp) / 'app'
        shutil.copytree(baseline_bundle / 'payloads/buster-arm', app_copy)
        # Simulate user-edited local config surviving small upgrade check
        (app_copy / 'razr2-options.json').write_text('[{"Name":"Custom Room","Color":"blue"},{"Name":"Miller","Color":"silver"}]\n', encoding='utf-8')
        worker['prepare_small'](small_zip, target_version, app_copy)
    print(f'Verified prepare_small for {small_zip.name}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version', required=True)
    parser.add_argument('--publish-dir', type=Path, required=True)
    parser.add_argument('--compat-baseline', type=Path, default=None)
    parser.add_argument('--verify-small', nargs=2, metavar=('BASELINE_BUNDLE', 'SMALL_ZIP'), default=None)
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[1]
    if args.verify_small:
        verify_small_upgrade(repo, Path(args.verify_small[0]), Path(args.verify_small[1]), args.version)
        return
    assemble_final_bundle(repo, args.version, args.publish_dir, args.compat_baseline)


if __name__ == '__main__':
    main()
