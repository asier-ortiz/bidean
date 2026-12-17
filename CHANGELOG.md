# Changelog

## [0.12.1](https://github.com/asier-ortiz/bidean/compare/v0.12.0...v0.12.1) (2026-12-17)

### Bug Fixes

* **backend:** drop the base image's unused Pebble from the backend image ([3999c1f](https://github.com/asier-ortiz/bidean/commit/3999c1f22bd68542957885f9a2fdd3a015efd2c1))

## [0.12.0](https://github.com/asier-ortiz/bidean/compare/v0.11.0...v0.12.0) (2026-12-16)

### Features

* **backend:** import road courses from OpenStreetMap and lay incidents along them ([b5e4946](https://github.com/asier-ortiz/bidean/commit/b5e4946fd4b81bd1fc89fb809c59fc4399249021))
* **frontend:** draw a road along its exact course at every zoom ([4537800](https://github.com/asier-ortiz/bidean/commit/4537800c051a6f748f492f195d49586a34085ad5))
* **frontend:** four incident colours a driver can tell apart ([ce954eb](https://github.com/asier-ortiz/bidean/commit/ce954eb33627fbb6817687219421eafc24329806)), closes [#d32f2f](https://github.com/asier-ortiz/bidean/issues/d32f2f) [#c98a00](https://github.com/asier-ortiz/bidean/issues/c98a00) [#1e88e5](https://github.com/asier-ortiz/bidean/issues/1e88e5) [#8e24aa](https://github.com/asier-ortiz/bidean/issues/8e24aa)

## [0.11.0](https://github.com/asier-ortiz/bidean/compare/v0.10.0...v0.11.0) (2026-12-15)

### Features

* **backend:** learn kilometre points from the live feed ([0be93fd](https://github.com/asier-ortiz/bidean/commit/0be93fd05a018a317f4b0f11822b3605bb8b9237))
* **frontend:** draw incidents placed by kilometre like published ones ([8815e64](https://github.com/asier-ortiz/bidean/commit/8815e64bb8306c5374c9864fa9cc92ac42128ebf))

## [0.10.0](https://github.com/asier-ortiz/bidean/compare/v0.9.0...v0.10.0) (2026-12-15)

### Features

* **frontend:** explain the map's marks in a legend ([5c52ba8](https://github.com/asier-ortiz/bidean/commit/5c52ba864ceb18c1b29902e927588c4b52425732))
* **frontend:** lay the heatmaps down a phone's screen ([d24dd8c](https://github.com/asier-ortiz/bidean/commit/d24dd8c72bfb03396ce033967dfe157ee159d4ab))

### Bug Fixes

* **frontend:** stop the road page's road looking broken at mid zooms ([e327990](https://github.com/asier-ortiz/bidean/commit/e327990fe265aa144ee8266674affdb4738a7e36))

## [0.9.0](https://github.com/asier-ortiz/bidean/compare/v0.8.0...v0.9.0) (2026-12-15)

### Features

* **frontend:** open any incident on its road, shown in place ([7d42b28](https://github.com/asier-ortiz/bidean/commit/7d42b2849e3e2ee7145b733d98abcf1d1c51d302))

### Bug Fixes

* **frontend:** colour the hexagon map with a single class too ([0eac4bf](https://github.com/asier-ortiz/bidean/commit/0eac4bf348d8f36cfe94833a028571074f682fd4))

## [0.8.0](https://github.com/asier-ortiz/bidean/compare/v0.7.0...v0.8.0) (2026-12-15)

### Features

* **backend:** serve every road drawn through its kilometre points ([0ce86b2](https://github.com/asier-ortiz/bidean/commit/0ce86b234808acaaf7f64a17ef06f925ac038e49))
* **frontend:** point at any road on the map, at any zoom ([cb5d386](https://github.com/asier-ortiz/bidean/commit/cb5d386ea2e1387e63e37a02c840bf7280eb7c45))

## [0.7.0](https://github.com/asier-ortiz/bidean/compare/v0.6.0...v0.7.0) (2026-12-14)

### Features

* **backend:** tell which way along the road each incident concerns ([a4d4308](https://github.com/asier-ortiz/bidean/commit/a4d4308ca16810f880da2908968064262b461765))
* **frontend:** take a road or a trip one way ([b7216f7](https://github.com/asier-ortiz/bidean/commit/b7216f78e11cdc769cf1c2866c11259a95dd1412))

## [0.6.0](https://github.com/asier-ortiz/bidean/compare/v0.5.0...v0.6.0) (2026-12-14)

### Features

* **backend:** serve every road's kilometre points for the browser ([c9f4e90](https://github.com/asier-ortiz/bidean/commit/c9f4e90fb7343a005fd8f7e53d1cd57c17fddd75))
* **frontend:** show what is near the visitor, worked out on the device ([f9ca52a](https://github.com/asier-ortiz/bidean/commit/f9ca52a85b122aef70cfe000c7faa3b97dd468d5))

### Bug Fixes

* **frontend:** let the near-me radius radios take the pointer ([a01b083](https://github.com/asier-ortiz/bidean/commit/a01b083e0662209baa8f0ab4e39b41b8e4edd615))
* **infra:** let the site itself ask for the visitor's position ([f13cae2](https://github.com/asier-ortiz/bidean/commit/f13cae250eb04a029779a657e8fe22fe3b887932))

## [0.5.0](https://github.com/asier-ortiz/bidean/compare/v0.4.0...v0.5.0) (2026-12-14)

### Features

* **backend:** take up to 30 alerts per browser ([ab225e1](https://github.com/asier-ortiz/bidean/commit/ab225e1ed49160a5b5a01987b4d65539402aa113))
* **frontend:** follow roads with a star and see them on the home page ([b08d8cb](https://github.com/asier-ortiz/bidean/commit/b08d8cb854ea7f80ea6ca71626f4d86dade05b5b))

## [0.4.0](https://github.com/asier-ortiz/bidean/compare/v0.3.0...v0.4.0) (2026-12-14)

### Features

* **frontend:** warm the light theme ([5fb32f1](https://github.com/asier-ortiz/bidean/commit/5fb32f198ad34ed84e4381ac24f6e4a75b362ccc))

### Bug Fixes

* **backend:** keep the live heartbeat going when a dropped stream will not close ([272a06b](https://github.com/asier-ortiz/bidean/commit/272a06b2a31e1308125fab902a38cf68c73e1b61))
* **frontend:** fit the header on phones narrower than 406 px ([ada216f](https://github.com/asier-ortiz/bidean/commit/ada216f78472833aa286b1d1d6be962f15d0d756))

## [0.3.0](https://github.com/asier-ortiz/bidean/compare/v0.2.0...v0.3.0) (2026-12-14)

### Features

* **backend:** name the towns along each road and fix two outdated road codes ([2a43c2b](https://github.com/asier-ortiz/bidean/commit/2a43c2b13884878393ec90a78a1e5f9600f76b79))
* **frontend:** find roads by town and list every road by network ([7038d43](https://github.com/asier-ortiz/bidean/commit/7038d43386bf18d90bd4eca2330fc728e1a641df))

## [0.2.0](https://github.com/asier-ortiz/bidean/compare/v0.1.0...v0.2.0) (2026-12-14)

### Features

* **backend:** give a road's extent and trace with its detail ([6d45f9d](https://github.com/asier-ortiz/bidean/commit/6d45f9d61cbf419ce0ad553046370351de94b58c))
* **frontend:** draw the road on the map and open roads from it ([435774a](https://github.com/asier-ortiz/bidean/commit/435774a7b0f1444921a587d4944faf17d488b77d))

## [0.1.0](https://github.com/asier-ortiz/bidean/compare/v0.0.0...v0.1.0) (2026-12-13)

### Features

* **backend:** add an admin area behind Spring Security ([e53884a](https://github.com/asier-ortiz/bidean/commit/e53884af3e69ed4d2b3357fc11417f5cda5a6478))
* **backend:** add the road catalogue ([3c37aa9](https://github.com/asier-ortiz/bidean/commit/3c37aa9ff106463b82d43670799147ba31d540ba))
* **backend:** add the shared road vocabulary ([b74169d](https://github.com/asier-ortiz/bidean/commit/b74169db2fc913ae88addba12a28adf392a3401e))
* **backend:** expose Prometheus metrics for feeds, incidents, live pages and push ([4312fb5](https://github.com/asier-ortiz/bidean/commit/4312fb5a9087113f777c36dce4b34dfe5527f9c1))
* **backend:** import the incident history with Spring Batch ([0789cbb](https://github.com/asier-ortiz/bidean/commit/0789cbb15c8aa594e5f4d431dc9a68674742e6e9))
* **backend:** limit how often one client may subscribe to push ([c0b3fcf](https://github.com/asier-ortiz/bidean/commit/c0b3fcf18791bd654d51ac22a5114c7ddda12d7d))
* **backend:** place incidents by kilometre and measure how long they last ([38dabbf](https://github.com/asier-ortiz/bidean/commit/38dabbf1df5ce18d1ac2affbbe7e73de3118ba61))
* **backend:** read the incident history from Open Data Euskadi ([7e2ca99](https://github.com/asier-ortiz/bidean/commit/7e2ca99b41acc26c3ad740ed736d1164eac29f77))
* **backend:** read the live DATEX II feed and the camera list ([30477b2](https://github.com/asier-ortiz/bidean/commit/30477b2a00e119c385f69d24b5f5107c7368d7bc))
* **backend:** send Web Push alerts for incidents on visitors' trips ([fa256f3](https://github.com/asier-ortiz/bidean/commit/fa256f3c09f2bdaeda1662dd3074ef9052c8d75b))
* **backend:** serve traffic cameras and their latest snapshot ([92e9503](https://github.com/asier-ortiz/bidean/commit/92e95033834dd49d5ad09f73dd9f6d273483546f))
* **backend:** stream incident changes to open pages ([686fa66](https://github.com/asier-ortiz/bidean/commit/686fa660437b404593e620ca56c6915021bdd175))
* **backend:** track live incidents and how long they last ([bf35c76](https://github.com/asier-ortiz/bidean/commit/bf35c7619d886c76f9418940e245f033019e79a8))
* **frontend:** add the live map and a page for every road ([e3aad37](https://github.com/asier-ortiz/bidean/commit/e3aad37da7a5bd60baaef5c6a970b8c8f75613af))
* **frontend:** install as an app, and let the SSR server pass /api through ([51852e7](https://github.com/asier-ortiz/bidean/commit/51852e720f63feeb58206de325ee56f3d8326d15))
* **frontend:** keep pages live and add "my trips" ([56822fc](https://github.com/asier-ortiz/bidean/commit/56822fc58ea21d1a2ec6d84cd27404b2e3cf4913))
* **frontend:** send a nonce-based Content-Security-Policy and trust the proxy ([b98e50d](https://github.com/asier-ortiz/bidean/commit/b98e50df37c5e236873590e371e4cbd583ca136b))
* **frontend:** show each road's history and add the /datos page ([0d37cd6](https://github.com/asier-ortiz/bidean/commit/0d37cd6ffc8076b45957a509eabed77fddf21a7a))
* **frontend:** turn on alerts for a trip, and add the admin page ([989276e](https://github.com/asier-ortiz/bidean/commit/989276e03138f795038b9ae2e070f5d7f6b029a4))
* **infra:** run the whole stack with Compose behind Caddy ([9171888](https://github.com/asier-ortiz/bidean/commit/91718884fbccfbdd005ccab350fbe701ee5865de))

### Bug Fixes

* **backend:** end live streams when the application shuts down ([d0d03ec](https://github.com/asier-ortiz/bidean/commit/d0d03ec7aebcce29c66b1cc56a18373e37e0648f))
* **backend:** forget camera positions far from the Basque Country ([fd53f98](https://github.com/asier-ortiz/bidean/commit/fd53f98e62154c940ad15c53610e01803ba6aed0))
* **backend:** let kilometre index rebuilds take turns ([98d944a](https://github.com/asier-ortiz/bidean/commit/98d944ad11ae5f3bb3deb342dda64865564bf4a5))
* **backend:** one cache per history query, and kilometres read as numbers ([a540488](https://github.com/asier-ortiz/bidean/commit/a540488a7e568bca64c4ee2af8c8fada04af94ee))
* **backend:** show only road cameras, with snapshots from the new host ([b885f3d](https://github.com/asier-ortiz/bidean/commit/b885f3d01c726c86f0fc212ac23a0dd1ad4a394c))
* **backend:** trust the Basque public-sector CA on outbound calls ([727f6f6](https://github.com/asier-ortiz/bidean/commit/727f6f67468be295d9e58fc4adfadf8a563f9119))
* **frontend:** fix the accessibility issues axe-core found ([21f8da8](https://github.com/asier-ortiz/bidean/commit/21f8da81f4a26772dd859cd30651ac5cceea56bb))
* **frontend:** keep a trip's alerts as they were when subscribing fails ([ef72755](https://github.com/asier-ortiz/bidean/commit/ef7275529fe276b9428cb2fc0abe53b37e192aed))
* **frontend:** no trip notices for announcements, no reconnecting while hidden ([d49d082](https://github.com/asier-ortiz/bidean/commit/d49d0829890dae8745d663c0ed59e662b6c542a1))
* **frontend:** release maps with their page and refit when the road changes ([4dc2cc7](https://github.com/asier-ortiz/bidean/commit/4dc2cc7a5e8f199f9c28e6d42ba1ac6d3ea66deb))
* **release:** use the changelog preset that semantic-release 25 can render ([29f14ae](https://github.com/asier-ortiz/bidean/commit/29f14ae37edb6f8afa0454d15b0daa5fc18230b2))
