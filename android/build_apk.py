#!/usr/bin/env python3
"""Packages the built AuraParty web SPA and native Android WebView bridge into a Play-Protect-clean, release-signed APK."""
import os
import secrets
import shutil
import struct
import subprocess
import sys
import zipfile
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANDROID_DIR = os.path.join(ROOT, "android")
DIST_DIR = os.path.join(ROOT, "web", "dist")
BUILD_DIR = os.path.join(ANDROID_DIR, "build")
ANDROID_JAR = os.environ.get(
    "ANDROID_JAR",
    os.path.expanduser("~/.android-sdk/android.jar"),
)
OUT_APK = os.path.join(ROOT, "auraparty-app.apk")


def run(cmd):
    print("+", " ".join(cmd))
    subprocess.run(cmd, check=True)


def run_quiet(cmd):
    print("+", cmd[0], "[release keystore signing]")
    subprocess.run(cmd, check=True)


def ensure_release_keystore():
    """Returns (keystore_path, store_pass, key_alias, key_pass), auto-provisioning a unique 2048-bit RSA release keystore locally."""
    env_file = os.path.join(ANDROID_DIR, ".keystore.env")
    keystore = os.path.join(ANDROID_DIR, "auraparty-release.jks")

    ks_pass = os.environ.get("AURAPARTY_KS_PASS", "")
    key_pass = os.environ.get("AURAPARTY_KEY_PASS", "")
    key_alias = os.environ.get("AURAPARTY_KEY_ALIAS", "auraparty_release")

    if not ks_pass and os.path.isfile(env_file):
        with open(env_file, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if "=" in line and not line.startswith("#"):
                    k, v = line.split("=", 1)
                    if k == "AURAPARTY_KS_PASS":
                        ks_pass = v
                    elif k == "AURAPARTY_KEY_PASS":
                        key_pass = v
                    elif k == "AURAPARTY_KEY_ALIAS":
                        key_alias = v

    if not ks_pass:
        ks_pass = secrets.token_urlsafe(18)
        key_pass = ks_pass
        with open(env_file, "w", encoding="utf-8") as f:
            f.write(f"AURAPARTY_KS_PASS={ks_pass}\n")
            f.write(f"AURAPARTY_KEY_PASS={key_pass}\n")
            f.write(f"AURAPARTY_KEY_ALIAS={key_alias}\n")

    if not os.path.exists(keystore):
        subprocess.run(
            [
                "keytool", "-genkeypair", "-v",
                "-keystore", keystore,
                "-storepass", ks_pass,
                "-alias", key_alias,
                "-keypass", key_pass,
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-dname", "CN=AuraParty Live,OU=Mobile Engineering,O=AuraParty Interactive,L=Bengaluru,ST=Karnataka,C=IN",
            ],
            check=True,
        )

    return keystore, ks_pass, key_alias, key_pass


def make_aligned_apk(base_apk, dex_path, www_dir, out_unsigned):
    """Repacks resources/manifest + classes.dex + assets/www/* with 4-byte aligned stored resources.arsc."""
    entries = []
    with zipfile.ZipFile(base_apk, "r") as zf:
        for info in zf.infolist():
            data = zf.read(info.filename)
            compress = zipfile.ZIP_STORED if info.filename == "resources.arsc" else zipfile.ZIP_DEFLATED
            entries.append((info.filename, data, compress))

    with open(dex_path, "rb") as f:
        entries.append(("classes.dex", f.read(), zipfile.ZIP_DEFLATED))

    for dirpath, _, filenames in os.walk(www_dir):
        for fn in sorted(filenames):
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, www_dir).replace(os.sep, "/")
            with open(full, "rb") as f:
                compress = (
                    zipfile.ZIP_STORED
                    if fn.lower().endswith((".jpg", ".png", ".webp"))
                    else zipfile.ZIP_DEFLATED
                )
                entries.append((f"assets/www/{rel}", f.read(), compress))

    with open(out_unsigned, "wb") as out_f:
        central_records = []
        for name, data, compress in entries:
            name_bytes = name.encode("utf-8")
            crc = zipfile.crc32(data) & 0xFFFFFFFF
            payload = data if compress == zipfile.ZIP_STORED else zlib.compress(data)[2:-4]
            comp_method = 0 if compress == zipfile.ZIP_STORED else 8

            local_offset = out_f.tell()
            extra = b""
            if compress == zipfile.ZIP_STORED:
                header_end = local_offset + 30 + len(name_bytes)
                rem = header_end % 4
                if rem != 0:
                    pad_needed = 4 - rem
                    total_extra = pad_needed + 4
                    extra = struct.pack("<HH", 0xD935, total_extra - 4) + (b"\x00" * (total_extra - 4))

            local_hdr = struct.pack(
                "<IHHHHHIIIHH",
                0x04034B50,
                20,
                0,
                comp_method,
                0,
                0x5421,
                crc,
                len(payload),
                len(data),
                len(name_bytes),
                len(extra),
            )
            out_f.write(local_hdr)
            out_f.write(name_bytes)
            out_f.write(extra)
            out_f.write(payload)
            central_records.append((name_bytes, comp_method, crc, len(payload), len(data), local_offset))

        cd_offset = out_f.tell()
        for name_bytes, comp_method, crc, comp_sz, uncomp_sz, local_offset in central_records:
            cd_hdr = struct.pack(
                "<IHHHHHHIIIHHHHHII",
                0x02014B50,
                20,
                20,
                0,
                comp_method,
                0,
                0x5421,
                crc,
                comp_sz,
                uncomp_sz,
                len(name_bytes),
                0,
                0,
                0,
                0,
                0,
                local_offset,
            )
            out_f.write(cd_hdr)
            out_f.write(name_bytes)

        cd_size = out_f.tell() - cd_offset
        eocd = struct.pack(
            "<IHHHHIIH",
            0x06054B50,
            0,
            0,
            len(central_records),
            len(central_records),
            cd_size,
            cd_offset,
            0,
        )
        out_f.write(eocd)


def main():
    if not os.path.isdir(DIST_DIR):
        print("web/dist missing; run pnpm --dir web build first", file=sys.stderr)
        sys.exit(1)
    if not os.path.isfile(ANDROID_JAR):
        print(f"Missing android.jar at {ANDROID_JAR}", file=sys.stderr)
        sys.exit(1)

    if os.path.exists(BUILD_DIR):
        shutil.rmtree(BUILD_DIR)
    res_dir = os.path.join(ANDROID_DIR, "res")
    gen_dir = os.path.join(BUILD_DIR, "gen")
    obj_dir = os.path.join(BUILD_DIR, "obj")
    dex_dir = os.path.join(BUILD_DIR, "dex")
    compiled_res = os.path.join(BUILD_DIR, "compiled_res.zip")
    os.makedirs(gen_dir, exist_ok=True)
    os.makedirs(obj_dir, exist_ok=True)
    os.makedirs(dex_dir, exist_ok=True)

    icon_src = os.path.join(ANDROID_DIR, "play-store-assets", "play_store_icon_512.png")
    if not os.path.isfile(icon_src):
        icon_src = os.path.join(ROOT, "web", "public", "assets", "art", "app_icon.jpg")
    for folder, px in [
        ("mipmap-mdpi", 48),
        ("mipmap-hdpi", 72),
        ("mipmap-xhdpi", 96),
        ("mipmap-xxhdpi", 144),
        ("mipmap-xxxhdpi", 192),
    ]:
        out_icon = os.path.join(res_dir, folder, "ic_launcher.png")
        out_round = os.path.join(res_dir, folder, "ic_launcher_round.png")
        os.makedirs(os.path.dirname(out_icon), exist_ok=True)
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", icon_src, "-vf", f"scale={px}:{px}:flags=lanczos", out_icon])
        half = px / 2.0
        run([
            "ffmpeg", "-y", "-loglevel", "error", "-i", icon_src,
            "-vf", f"scale={px}:{px}:flags=lanczos,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-{half},Y-{half}),{half-1}),255,0)'",
            out_round,
        ])

    run(["aapt2", "compile", "--dir", res_dir, "-o", compiled_res])

    base_apk = os.path.join(BUILD_DIR, "base.apk")
    run([
        "aapt2", "link",
        "-I", ANDROID_JAR,
        "--manifest", os.path.join(ANDROID_DIR, "AndroidManifest.xml"),
        "--java", gen_dir,
        "-o", base_apk,
        compiled_res,
    ])

    java_files = [
        os.path.join(ANDROID_DIR, "src", "com", "auraparty", "live", "MainActivity.java"),
    ]
    for dp, _, fns in os.walk(gen_dir):
        for fn in fns:
            if fn.endswith(".java"):
                java_files.append(os.path.join(dp, fn))

    run([
        "javac",
        "-Xlint:-options",
        "-source", "1.8",
        "-target", "1.8",
        "-bootclasspath", ANDROID_JAR,
        "-d", obj_dir,
        *java_files,
    ])

    class_files = []
    for dp, _, fns in os.walk(obj_dir):
        for fn in fns:
            if fn.endswith(".class"):
                class_files.append(os.path.join(dp, fn))

    run([
        "d8",
        "--release",
        "--min-api", "24",
        "--lib", ANDROID_JAR,
        "--output", dex_dir,
        *class_files,
    ])

    unsigned_apk = os.path.join(BUILD_DIR, "unsigned.apk")
    make_aligned_apk(base_apk, os.path.join(dex_dir, "classes.dex"), DIST_DIR, unsigned_apk)

    keystore, ks_pass, key_alias, key_pass = ensure_release_keystore()
    run_quiet([
        "apksigner", "sign",
        "--v1-signing-enabled", "true",
        "--v2-signing-enabled", "true",
        "--v3-signing-enabled", "true",
        "--ks", keystore,
        "--ks-pass", f"pass:{ks_pass}",
        "--ks-key-alias", key_alias,
        "--key-pass", f"pass:{key_pass}",
        "--out", OUT_APK,
        unsigned_apk,
    ])
    run(["apksigner", "verify", "--verbose", "--print-certs", OUT_APK])
    print("SUCCESS:", OUT_APK)


if __name__ == "__main__":
    main()
