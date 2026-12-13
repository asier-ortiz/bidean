package com.asierortiz.bidean.feeds.datex;

import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;

/**
 * Declarative HTTP client for the DGT National Access Point. Spring generates the implementation;
 * base URL, timeouts and headers come from {@code spring.http.serviceclient.datex.*}.
 */
@HttpExchange(accept = "application/xml")
interface DatexClient {

    /** The whole publication as raw bytes: the parser reads the XML encoding itself. */
    @GetExchange("/SituationPublication/all/content.xml")
    byte[] situationPublication();
}
