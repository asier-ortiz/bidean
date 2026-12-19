/**
 * Admin: what an administrator needs to know and do, behind a login. The state of each feed, the
 * history imports Spring Batch has run (and starting one), the live streams and alerts, and the
 * module events still waiting for a listener, which are delivered again every few minutes or at once
 * from here.
 *
 * <p>One thing here needs no login: the yes or no an uptime monitor asks for ({@code
 * /api/v1/meta/health}), drawn from the same state and saying no more than is already public.
 */
@NullMarked
package com.asierortiz.bidean.admin;

import org.jspecify.annotations.NullMarked;
