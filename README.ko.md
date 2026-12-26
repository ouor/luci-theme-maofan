# 소형 공유기용 MaoFan

[English](README.md) · **한국어**

OpenWrt용 LuCI 테마 겸 가정용 네트워크 대시보드입니다.
[huladabang/luci-theme-maofan](https://github.com/huladabang/luci-theme-maofan) 1.3.4를 포크해, 샤오미 R1CL(싱글코어 MIPS, RAM 64MB) 같은
저사양 공유기에 맞게 덜어냈습니다. 기본 언어는 영어이고, 한국어와 중국어는 언어 팩으로 추가합니다.

![대시보드](docs/images/dashboard-ko.jpg)

스크린샷의 Wi-Fi와 하드웨어 정보는 시험용 가짜 데이터입니다.

<img src="docs/images/connections-ko.jpg" width="600" alt="연결 관계 그래프"> <img src="docs/images/mobile-ko.jpg" width="180" alt="모바일 화면">

## 시험 상태

| 대상 | 상태 |
| --- | --- |
| OpenWrt 25.12.7, `.apk` | x86에서 가짜 Wi-Fi 데이터로 설치, 삭제, 화면 확인 |
| OpenWrt 23.05와 24.10, `.ipk` | 이 포크에서는 시험하지 않음 |
| 샤오미 R1CL 실기기 | 아직 시험하지 않음 |

ucode 템플릿을 쓰는 LuCI가 필요해서 OpenWrt 22.03 이하에서는 동작하지 않습니다.

## 볼 수 있는 정보

- 다운로드·업로드 속도, 연결된 기기 수, 트래픽 그래프(15분, 오늘, 7일)
- 인터넷 정보: WAN 주소, 게이트웨이와 지연, DNS, IPv6
- 온라인·오프라인 기기의 실시간 속도, 트래픽, 신호, 이름·아이콘 지정, 고정 IP
- 실시간 연결 관계 그래프와 연결 목록
- CPU, 메모리, 스토리지, Wi-Fi, 포트

## 원본과 다른 점

| 변경 | 이유 |
| --- | --- |
| 원문은 영어, 번역은 `po/` 언어 팩 | 원본은 중국어가 코드에 박혀 있음. ntbowen의 [PR 74](https://github.com/huladabang/luci-theme-maofan/pull/74) 기반 |
| 연결 수 대신 연결된 기기 수 | 카드를 누르면 실시간 연결 창이 열림 |
| 자체 업데이트와 업데이트 확인 제거 | 원본 버전으로 덮어쓰게 됨 |
| NAT 유형 검사, STUN 도구, 공인 IP 줄 제거 | 외부 서버와 별도 실행 파일이 필요함 |
| Bing 배경 다운로드 제거 | 로그인 화면은 로컬 이미지나 내장 그라데이션 사용 |
| 광 모듈(PON), FullCone 표시 제거 | 대상 기기에 없음 |
| 수집 간격 3초 → 5초 | 느린 CPU의 부담을 줄임 |

테마와 대시보드 때문에 공유기가 외부 서버에 접속하는 일은 없습니다. 자기 게이트웨이에 ping만 보냅니다.

## 설치

[릴리즈](https://github.com/ouor/luci-theme-maofan/releases)에서 패키지를 내려받습니다.

OpenWrt 25.12 이상:

```sh
apk add --allow-untrusted ./maofan-data-*.apk ./luci-app-maofan-*.apk ./luci-theme-maofan-*.apk
apk add --allow-untrusted ./luci-i18n-maofan-ko-*.apk ./luci-i18n-maofan-theme-ko-*.apk
```

OpenWrt 23.05, 24.10:

```sh
opkg install ./maofan-data_*.ipk ./luci-app-maofan_*.ipk ./luci-theme-maofan_*.ipk
opkg install ./luci-i18n-maofan-ko_*.ipk ./luci-i18n-maofan-theme-ko_*.ipk
```

테마와 한국어 켜기:

```sh
uci set luci.main.mediaurlbase='/luci-static/maofan'; uci set luci.main.lang='ko'; uci commit luci
```

기본 테마로 되돌리려면 `mediaurlbase`를 `/luci-static/bootstrap`으로 바꿉니다. LuCI 기본 메뉴까지 한국어로 보려면 공식 `luci-i18n-base-ko`도 설치하세요.

설정 항목, 빌드, 번역 방법은 [영어 README](README.md#settings)에 있습니다.

## 라이선스

[Apache-2.0](LICENSE). 원작자는 huladabang이며 OpenWrt `luci-theme-bootstrap`이 포함되어 있습니다([NOTICE](NOTICE)).
원작자 후원: [mao.fan/fadian](https://mao.fan/fadian)
