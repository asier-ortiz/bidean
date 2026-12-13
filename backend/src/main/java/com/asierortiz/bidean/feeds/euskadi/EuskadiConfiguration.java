package com.asierortiz.bidean.feeds.euskadi;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "euskadi", types = EuskadiTrafficClient.class)
class EuskadiConfiguration {}
