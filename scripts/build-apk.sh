#!/bin/sh
# Repackage dist/*.ipk as .apk for OpenWrt 25.12+. Needs apk-tools 3 and tar; run after build-ipk.py.
set -e
cd "$(dirname "$0")/../dist"
APK=${APK:-apk}
rm -f ./*.apk
for ipk in ./*.ipk; do
	work=$(mktemp -d)
	mkdir "$work/pkg" "$work/ctl" "$work/root"
	tar xzf "$ipk" -C "$work/pkg"
	tar xzf "$work/pkg/control.tar.gz" -C "$work/ctl"
	tar xzf "$work/pkg/data.tar.gz" -C "$work/root"
	field() { sed -n "s/^$1: //p" "$work/ctl/control"; }
	name=$(field Package)
	version=$(field Version)
	# OpenWrt keeps file and conffile lists here; sysupgrade reads them for backups.
	mkdir -p "$work/root/lib/apk/packages"
	(cd "$work/root" && find . -type f ! -path './lib/apk/*' | sed 's/^\.//' | sort) > "$work/list"
	mv "$work/list" "$work/root/lib/apk/packages/$name.list"
	[ ! -f "$work/ctl/conffiles" ] || cp "$work/ctl/conffiles" "$work/root/lib/apk/packages/$name.conffiles"
	set -- --info "name:$name" --info "version:$version" --info "arch:noarch" \
		--info "description:$(field Description)" --info "license:Apache-2.0" \
		--info "origin:luci-theme-maofan" --info "url:https://github.com/ouor/luci-theme-maofan" \
		--info "depends:$(field Depends | tr -d ,)" \
		--files "$work/root" --output "$name-$version.apk"
	if [ -f "$work/ctl/postinst" ]; then
		cp "$work/ctl/postinst" "$work/ctl/postupgrade"
		set -- "$@" --script "post-install:$work/ctl/postinst" --script "post-upgrade:$work/ctl/postupgrade"
	fi
	[ ! -f "$work/ctl/prerm" ] || set -- "$@" --script "pre-deinstall:$work/ctl/prerm"
	[ ! -f "$work/ctl/postrm" ] || set -- "$@" --script "post-deinstall:$work/ctl/postrm"
	"$APK" mkpkg "$@"
	echo "$name-$version.apk"
	rm -rf "$work"
done
sha256sum ./*.ipk ./*.apk | sed 's# \./# #' > SHA256SUMS
