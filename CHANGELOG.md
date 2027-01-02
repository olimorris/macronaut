# Changelog

## [1.3.0](https://github.com/olimorris/macronaut/compare/v1.2.0...v1.3.0) (2027-01-02)


### Features

* copy a food from a past day to today ([#153](https://github.com/olimorris/macronaut/issues/153)) ([98acf8b](https://github.com/olimorris/macronaut/commit/98acf8bc0fcea6082ac052fb35c968f67e69c1a5))

## [1.2.0](https://github.com/olimorris/macronaut/compare/v1.1.0...v1.2.0) (2026-12-30)


### Features

* add the USDA's generic foods to search ([#134](https://github.com/olimorris/macronaut/issues/134)) ([b5592b9](https://github.com/olimorris/macronaut/commit/b5592b9f9a3ccb05cef71eda51f1d2929daad978))
* export your food log and weights as CSV ([#132](https://github.com/olimorris/macronaut/issues/132)) ([ac467a2](https://github.com/olimorris/macronaut/commit/ac467a24774631d0ff5bd6e5ceb92e887533f82f))
* let ChatGPT connect with sign-in and approval ([#133](https://github.com/olimorris/macronaut/issues/133)) ([2c85aab](https://github.com/olimorris/macronaut/commit/2c85aabadc66bd9d7bbc758a7a128f0e0026fb99))
* let Gemini connect without an ID and secret ([#141](https://github.com/olimorris/macronaut/issues/141)) ([2a7b825](https://github.com/olimorris/macronaut/commit/2a7b825515198b0ca31923dbb677450008af287d))
* let people connect any other app with an ID and secret ([#136](https://github.com/olimorris/macronaut/issues/136)) ([39bff94](https://github.com/olimorris/macronaut/commit/39bff94ae193bfd1071d696f89fe62374d5a7c1a))
* let people log food in ounces ([#137](https://github.com/olimorris/macronaut/issues/137)) ([144c5ec](https://github.com/olimorris/macronaut/commit/144c5ecdb73898be3167e90c29c9efd21ade59a6))
* put foods from the person's country first in search ([#135](https://github.com/olimorris/macronaut/issues/135)) ([0de7719](https://github.com/olimorris/macronaut/commit/0de77190bc7d783c50837fc31d44e8c4b6f8c4b9))
* show when a connection was added and last used on separate lines ([#139](https://github.com/olimorris/macronaut/issues/139)) ([d51b29a](https://github.com/olimorris/macronaut/commit/d51b29a13f9fc90df6d6a5ccc0ff3032af7555ee))


### Bug Fixes

* find why an undone food sometimes isn't sent ([#138](https://github.com/olimorris/macronaut/issues/138)) ([80478df](https://github.com/olimorris/macronaut/commit/80478dfcbb530987d377543c645e354452e4da74))
* give the right reason when undoing an added food fails ([#147](https://github.com/olimorris/macronaut/issues/147)) ([e6c1f6c](https://github.com/olimorris/macronaut/commit/e6c1f6cb29098918172d5d6049f65acdffd16d99))
* keep food search working when Open Food Facts refuses it ([#140](https://github.com/olimorris/macronaut/issues/140)) ([60f6230](https://github.com/olimorris/macronaut/commit/60f6230cb07a08b2a1b916088f456a1878b46a7c))
* move the side strip when the app changes halves while typing ([#129](https://github.com/olimorris/macronaut/issues/129)) ([3cbb769](https://github.com/olimorris/macronaut/commit/3cbb76953ecba84d7cf892a937e5f1e935b75f60))
* use clearer names in what AI apps and the CSV export show ([#142](https://github.com/olimorris/macronaut/issues/142)) ([455a81c](https://github.com/olimorris/macronaut/commit/455a81cf52df4b973de161e6812838077cb44a0f))

## [1.1.0](https://github.com/olimorris/macronaut/compare/v1.0.0...v1.1.0) (2026-12-28)


### Features

* ask for the password before 2FA is turned on ([#108](https://github.com/olimorris/macronaut/issues/108)) ([9aa5a2e](https://github.com/olimorris/macronaut/commit/9aa5a2ec81997fcec4416da2b495f333052c9472))
* ask for the password before an app is connected ([#107](https://github.com/olimorris/macronaut/issues/107)) ([b8b91f3](https://github.com/olimorris/macronaut/commit/b8b91f36a62e3265ec302429ac20176b3347b81a))
* let people change their password in Settings ([#122](https://github.com/olimorris/macronaut/issues/122)) ([d756cdb](https://github.com/olimorris/macronaut/commit/d756cdb6a052ec6e5907154098ec0d9c41aec000))
* link to the guides from Settings ([#127](https://github.com/olimorris/macronaut/issues/127)) ([5624499](https://github.com/olimorris/macronaut/commit/56244998283eb9dbc860df1e321d5cf419618f1c))


### Bug Fixes

* keep the strip's app icon clear of the clock when the Dynamic Island is in use ([#109](https://github.com/olimorris/macronaut/issues/109)) ([bef93af](https://github.com/olimorris/macronaut/commit/bef93affe02d6b23fab1db1e33ff58b60ba81d3e))
* limit how big the container logs can grow ([#112](https://github.com/olimorris/macronaut/issues/112)) ([eea734e](https://github.com/olimorris/macronaut/commit/eea734efee5eb29b8dd040cbdb3ef011808866cd))
* limit the length of a serving size from Open Food Facts ([#111](https://github.com/olimorris/macronaut/issues/111)) ([8686e86](https://github.com/olimorris/macronaut/commit/8686e86a25ff1af25a02d0cd8cdbc01b465f17c1))
* search once per Enter press, and open version links in a new tab ([#104](https://github.com/olimorris/macronaut/issues/104)) ([ce59e12](https://github.com/olimorris/macronaut/commit/ce59e126cb239107df9310a66fec74ec4ba0efd2))
* treat a negative alcohol value from Open Food Facts as not given ([#103](https://github.com/olimorris/macronaut/issues/103)) ([810f077](https://github.com/olimorris/macronaut/commit/810f077fb4b6caf759488091128822b88f0e06c6))

## 1.0.0 (2026-12-28)


### Features

* credit Oli Morris and link to Buy Me a Coffee in Settings ([#100](https://github.com/olimorris/macronaut/issues/100)) ([ba91a76](https://github.com/olimorris/macronaut/commit/ba91a76ff065672fc453bf1054aeffa5bc91825e))
* install and upgrade from the released Docker image ([#86](https://github.com/olimorris/macronaut/issues/86)) ([c67ed0a](https://github.com/olimorris/macronaut/commit/c67ed0a3365eadf64d5ca2a5d9bfe0a20d9f2965))
* let Claude look foods up in Open Food Facts ([#85](https://github.com/olimorris/macronaut/issues/85)) ([6cc9baf](https://github.com/olimorris/macronaut/commit/6cc9baf74ddb654884a52a5795c1269a595ff042))
* let people change their username ([#93](https://github.com/olimorris/macronaut/issues/93)) ([bf811dc](https://github.com/olimorris/macronaut/commit/bf811dc7b24218908cab77e8e914650757c94332))
* search Open Food Facts by itself when nothing matches ([#92](https://github.com/olimorris/macronaut/issues/92)) ([f4cdd59](https://github.com/olimorris/macronaut/commit/f4cdd59266fe96282db7c6729077ab64e22593e3))
* search Open Food Facts by pressing Enter ([#84](https://github.com/olimorris/macronaut/issues/84)) ([652cfbb](https://github.com/olimorris/macronaut/commit/652cfbb83434984056bbfe13afcf7b5862f5cf9f))
* show foods you've logged first in search ([#89](https://github.com/olimorris/macronaut/issues/89)) ([9354337](https://github.com/olimorris/macronaut/commit/935433740fb3b9657348c2cab007941af53d9c99))
* show the short commit hash and a GitHub icon by the version ([#96](https://github.com/olimorris/macronaut/issues/96)) ([509f609](https://github.com/olimorris/macronaut/commit/509f609414a2e2433234a46bcc9bf21904365863))
* show the version in the sidebar and Settings ([#90](https://github.com/olimorris/macronaut/issues/90)) ([b95476e](https://github.com/olimorris/macronaut/commit/b95476e33944821cf9585f400fe5c16347550bd3))


### Bug Fixes

* correct kilojoules entered as calories in Open Food Facts ([#91](https://github.com/olimorris/macronaut/issues/91)) ([a985a59](https://github.com/olimorris/macronaut/commit/a985a599190b12580d8755e58d3e7a8426f7db70))
* drop the "Change username" line under the name in Settings ([#98](https://github.com/olimorris/macronaut/issues/98)) ([2e2fcfb](https://github.com/olimorris/macronaut/commit/2e2fcfb34980bdf85e8181cb8942f34f7fd138f1))
* fix the broken main: bun run test ([#94](https://github.com/olimorris/macronaut/issues/94)) ([f6e5aa4](https://github.com/olimorris/macronaut/commit/f6e5aa4b69bff0f10223cc2f793e7c1d4d0c3624))
* keep food names on Today to one line ([#95](https://github.com/olimorris/macronaut/issues/95)) ([fd12276](https://github.com/olimorris/macronaut/commit/fd12276b61874388ad41137ccfafabb427b15839))
