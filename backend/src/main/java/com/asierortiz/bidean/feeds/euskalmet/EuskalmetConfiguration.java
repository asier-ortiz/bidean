package com.asierortiz.bidean.feeds.euskalmet;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "euskalmet", types = EuskalmetClient.class)
class EuskalmetConfiguration {}
