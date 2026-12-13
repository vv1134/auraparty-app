#!/usr/bin/env python3
"""Packages the built AuraParty web SPA and native Android WebView bridge into a 4-byte-aligned signed APK."""
import os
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


def write_png(path, size):
    """Generates an emerald-and-gold AuraParty emblem PNG icon of size x size."""
    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    rows = []
    half = size / 2.0
    r_outer = size * 0.44
    r_inner = size * 0.38
    for y in range(size):
        row = bytearray([0])
        dy = y - half + 0.5
        for x in range(size):
            dx = x - half + 0.5
            dist = (dx * dx + dy * dy) ** 0.5
            nx = dx / (size * 0.5)
            ny = dy / (size * 0.5)
            # Crown silhouette near center
            in_crown = (
                abs(nx) < 0.42
                and -0.22 < ny < 0.24
                and (
                    ny > 0.05
                    or abs(nx) < 0.10
                    or (abs(nx - 0.25) < 0.09 and ny > -0.14)
                    or (abs(nx + 0.25) < 0.09 and ny > -0.14)
                )
            )
            if in_crown:
                r, g, b, a = (245, 194, 66, 255)
            elif dist <= r_inner:
                # Deep emerald radial gradient
                t = dist / max(1.0, r_inner)
                r, g, b, a = (
                    int(14 - 10 * t),
                    int(96 - 50 * t),
                    int(62 - 32 * t),
                    255,
                )
            elif dist <= r_outer:
                # Gold border ring
                r, g, b, a = (245, 194, 66, 255)
            else:
                r, g, b, a = (0, 0, 0, 0)
            row.extend((r, g, b, a))
        rows.append(bytes(row))

    raw = b"".join(rows)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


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

    icon_src = os.path.join(ROOT, "web", "public", "assets", "art", "app_icon.jpg")
    for folder, px in [
        ("mipmap-mdpi", 48),
        ("mipmap-hdpi", 72),
        ("mipmap-xhdpi", 96),
        ("mipmap-xxhdpi", 144),
        ("mipmap-xxxhdpi", 192),
    ]:
        out_icon = os.path.join(res_dir, folder, "ic_launcher.png")
        os.makedirs(os.path.dirname(out_icon), exist_ok=True)
        if os.path.isfile(icon_src) and shutil.which("ffmpeg"):
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", icon_src, "-vf", f"scale={px}:{px}", out_icon])
        else:
            write_png(out_icon, px)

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
        os.path.join(ANDROID_DIR, "src", "com", "auraparty", "app", "MainActivity.java"),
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
        "--min-api", "24",
        "--lib", ANDROID_JAR,
        "--output", dex_dir,
        *class_files,
    ])

    unsigned_apk = os.path.join(BUILD_DIR, "unsigned.apk")
    make_aligned_apk(base_apk, os.path.join(dex_dir, "classes.dex"), DIST_DIR, unsigned_apk)

    keystore = os.path.join(ANDROID_DIR, "debug.keystore")
    if not os.path.exists(keystore):
        run([
            "keytool", "-genkeypair", "-v",
            "-keystore", keystore,
            "-storepass", "android",
            "-alias", "auraparty",
            "-keypass", "android",
            "-keyalg", "RSA",
            "-keysize", "2048",
            "-validity", "10000",
            "-dname", "CN=AuraParty,O=AuraParty,C=IN",
        ])

    run([
        "apksigner", "sign",
        "--ks", keystore,
        "--ks-pass", "pass:android",
        "--ks-key-alias", "auraparty",
        "--key-pass", "pass:android",
        "--out", OUT_APK,
        unsigned_apk,
    ])
    run(["apksigner", "verify", "--verbose", OUT_APK])
    print("SUCCESS:", OUT_APK)


if __name__ == "__main__":
    main()
