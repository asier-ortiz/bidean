package com.asierortiz.bidean.feeds.osm;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "overpass", types = OverpassClient.class)
class OverpassConfiguration {}
