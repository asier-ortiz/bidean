package com.asierortiz.bidean.feeds.router;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "router", types = RouterClient.class)
class RouterConfiguration {}
