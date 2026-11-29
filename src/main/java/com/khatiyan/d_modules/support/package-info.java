/**
 * Report a problem (ROADMAP P5.5, 2026-11-28).
 *
 * <p>An owner, manager or tenant tells us, from inside the app, that something
 * went wrong: where, what happened, up to three photos, and the app version and
 * phone it happened on. Each report is saved here first, then mailed to the
 * support inbox ({@code SUPPORT_EMAIL}) through the mail outbox, so a mail that
 * fails is retried and never loses the report.
 *
 * <p>Reports reach us, not the property: that is why this is not a concern. The
 * reference code ({@code BUG-...}) is ours, kept here and in the mail, and never
 * shown to the reporter (user, 2026-11-28).
 */
@org.springframework.modulith.ApplicationModule(type = org.springframework.modulith.ApplicationModule.Type.OPEN)
package com.khatiyan.d_modules.support;
