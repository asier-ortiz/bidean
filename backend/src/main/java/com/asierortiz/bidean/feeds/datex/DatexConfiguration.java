package com.asierortiz.bidean.feeds.datex;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "datex", types = DatexClient.class)
class DatexConfiguration {}
