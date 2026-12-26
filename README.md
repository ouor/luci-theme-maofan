# MaoFan for small routers

**English** · [한국어](README.ko.md)

A LuCI theme and home network dashboard for OpenWrt. This is a fork of
[huladabang/luci-theme-maofan](https://github.com/huladabang/luci-theme-maofan) 1.3.4, trimmed for
low-end routers such as the Xiaomi R1CL (single-core MIPS, 64 MB RAM). The interface is in English, with
optional Korean and Chinese language packs.

![Dashboard](docs/images/dashboard-ko.jpg)

<img src="docs/images/connections-ko.jpg" width="600" alt="Live connections graph"> <img src="docs/images/mobile-ko.jpg" width="180" alt="Mobile layout">

Screenshots show the Korean language pack with simulated Wi-Fi and hardware data.

## Status

| Target | State |
| --- | --- |
| OpenWrt 25.12.7, `.apk` | Install, removal and the interface tested on x86 with simulated Wi-Fi |
| OpenWrt 23.05 and 24.10, `.ipk` | Not tested in this fork |
| Xiaomi R1CL hardware | Not tested yet |

LuCI must use ucode templates, so OpenWrt 22.03 and older do not work.

## What it shows

- Download and upload speed, number of connected devices, traffic graph (15 minutes, today, 7 days)
- Internet details: WAN address, gateway and its latency, DNS, IPv6
- Devices online and offline, with live speed, traffic, signal, custom name and icon, and static IP
- Live connections as a graph or a list
- CPU, memory, storage, Wi-Fi networks and ports

## Differences from upstream

| Change | Reason |
| --- | --- |
| English source text, language packs in `po/` | Upstream text is hardcoded Chinese. Based on [PR 74](https://github.com/huladabang/luci-theme-maofan/pull/74) by ntbowen |
| Connected devices instead of the connection count | Click the card to open live connections |
| No self-update or update check | It would overwrite this fork with the upstream version |
| No NAT type test, STUN helper or public IP row | Needs an external server and a native binary |
| No Bing wallpaper downloads | The login page uses local images or built-in gradients |
| No fibre (PON) panel or FullCone tile | Not present on the target hardware |
| Collects every 5 seconds instead of 3 | Less load on slow CPUs |

The router makes no requests to outside servers for the theme or dashboard, apart from pinging its own gateway.

## Install

Download the packages from [Releases](https://github.com/ouor/luci-theme-maofan/releases).

OpenWrt 25.12 and newer:

```sh
apk add --allow-untrusted ./maofan-data-*.apk ./luci-app-maofan-*.apk ./luci-theme-maofan-*.apk
apk add --allow-untrusted ./luci-i18n-maofan-ko-*.apk ./luci-i18n-maofan-theme-ko-*.apk   # Korean, optional
```

OpenWrt 23.05 and 24.10:

```sh
opkg install ./maofan-data_*.ipk ./luci-app-maofan_*.ipk ./luci-theme-maofan_*.ipk
opkg install ./luci-i18n-maofan-ko_*.ipk ./luci-i18n-maofan-theme-ko_*.ipk   # Korean, optional
```

Then switch the theme on:

```sh
uci set luci.main.mediaurlbase='/luci-static/maofan'; uci commit luci
```

To go back, set it to `/luci-static/bootstrap`.

For Korean, also install the official `luci-i18n-base-ko` package, which translates LuCI's own menus, and run
`uci set luci.main.lang='ko'; uci commit luci`. For Chinese, use the `zh-cn` packages.

If you add the packages to an OpenWrt source tree instead, copy `packages/` to
`package/maofan/`.

## Settings

The gear button covers the common ones. The rest are in `/etc/config/maofan`:

| Option | Default | Meaning |
| --- | --- | --- |
| `wan` | `auto` | Uplink interface, or a list such as `wan1,wan2` |
| `interval` | `5` | Seconds between samples, 1 to 30 |
| `history_minutes` | `15` | Length of the live graph |
| `collector` | `1` | `0` turns the background collector off |
| `wallpaper_mode` | `local` | `local` uses images in `/www/luci-static/maofan/background/`, `gradient` uses only the built-in gradients |
| `wifi_query` | `auto` | `ubus` or `cli` to force how Wi-Fi details are read |

Hardware flow offloading can make per-device traffic read too low, because offloaded packets skip the kernel counters.

## Development

```sh
python3 scripts/build-ipk.py      # dist/*.ipk
sh scripts/build-apk.sh           # dist/*.apk, Linux with apk-tools 3 (APK=/path/to/apk.static)
python3 scripts/check-js.py && node --test tests/core.test.mjs
python3 tests/check_packages.py
ucode tests/wan.test.uc           # and the other tests/*.test.uc
```

### Translations

Write user-facing text in English inside `_()` or `N_()`; never hardcode another language. Then:

```sh
python3 scripts/update-po.py      # adds new strings to every po/<lang>/ file, drops unused ones
python3 scripts/check-po.py       # also runs in CI
```

LuCI merges all catalogs into one table. If LuCI already has the same English text with a different meaning, add a context:
`_('Connected', 'maofan')`. A new language needs a `po/<lang>/` file and an entry in `LANGUAGES` in `scripts/build-ipk.py`.

## License

[Apache-2.0](LICENSE). Original work by huladabang; includes OpenWrt's `luci-theme-bootstrap`, see [NOTICE](NOTICE).
You can support the original author at [mao.fan/fadian](https://mao.fan/fadian).
