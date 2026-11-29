package com.khatiyan.d_modules.billing.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleLineItemResponse;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItemStatus;
import com.khatiyan.d_modules.billing.model.BillingCycleCategory;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItemType;
import com.khatiyan.d_modules.billing.model.BillingCycleStatus;
import com.khatiyan.d_modules.billing.model.BillingLineSettlementAction;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;

/**
 * Renders a tenancy bill receipt to PDF.
 *
 * <p>
 * <b>Why this is on the server.</b> The document used to be an HTML string built
 * in the app and handed to {@code expo-print}, whose web implementation is a
 * bare {@code window.print()} that ignores the markup entirely — a browser
 * printed the billing screen instead of the bill, and produced no file at all.
 * Generating here means one document, byte-identical whether the owner or the
 * tenant asked for it, and an ordinary file download on every platform.
 *
 * <p>
 * <b>The markup is XHTML, not HTML.</b> The renderer parses strictly: every tag
 * closes, every attribute is quoted, and there are no bare entities. That is
 * stricter than a browser and it is the point — a receipt that silently loses a
 * row because a tag was left open is worse than one that fails loudly.
 *
 * <p>
 * Inter is embedded rather than trusting the host's fonts, because the base-14
 * PDF fonts have no rupee sign: every amount on the page would render as a
 * missing-glyph box on a document whose entire purpose is amounts. It is also
 * the app's own typeface, so the paper matches the screen.
 */
@Service
public class BillReceiptPdfService {

    /** Dates are the tenant's, so they are read in the tenant's zone. */
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    /**
     * The app icon, as on the phone's home screen (user, 2026-11-26): navy tile, the towers and
     * the house with its lit window. Inlined so the PDF needs nothing beyond its own bytes.
     */
    private static final String LOGO_SRC = pngDataUri("receipt/khatiyan-mark.png");

    /** The letterhead's filled black icons (2026-11-27), the same glyphs the app's receipt draws. */
    private static final String PROPERTY_ICON_SRC = pngDataUri("receipt/icon-property.png");
    private static final String ADDRESS_ICON_SRC = pngDataUri("receipt/icon-address.png");
    private static final String PHONE_ICON_SRC = pngDataUri("receipt/icon-phone.png");
    private static final String EMAIL_ICON_SRC = pngDataUri("receipt/icon-email.png");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);
    private static final Pattern DAMAGE_CHARGE = Pattern.compile("^Damage (DMG-\\d{4}-\\d+): (.+?)(?: \\((D[123])\\))?(, split \\d+)?$");
    /**
     * The label the electricity run gives its charge (P1.6.d): "Electricity · Room 101 · 1 Nov to 23 Nov ·
     * 2 of 24 nights · 85 units", or "Electricity · fixed charge · 5 Oct to 5 Nov". Read here, as on
     * screen: the bill is "Electricity bill (1 Nov – 23 Nov)", its charge row
     * "Electricity charge (1 Nov – 23 Nov). 2 nights" (user, 2026-11-24).
     */
    private static final Pattern ELECTRICITY_CHARGE = Pattern.compile(
            "^Electricity · (?:Room .+? · )?(?:fixed charge · )?(\\d{1,2} [A-Za-z]{3}) to (\\d{1,2} [A-Za-z]{3})(?: · (\\d+) of \\d+ nights)?(?: · .*)?$");

    /**
     * The receipt as PDF bytes.
     *
     * @param cycle the bill, already authorised by the caller
     * @param letterhead the property's own heading — name, address and the
     *     owner's contact. Never a manager's: a receipt carrying a staff
     *     member's personal number hands every tenant the wrong person to chase.
     */
    public byte[] render(BillingCycleResponse cycle, ReceiptLetterhead letterhead) {
        String xhtml = buildXhtml(cycle, letterhead);

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            builder.withHtmlContent(xhtml, null);
            builder.useFont(() -> font("receipt/fonts/Inter-Regular.ttf"), "Inter", 400, PdfRendererBuilder.FontStyle.NORMAL, true);
            builder.useFont(() -> font("receipt/fonts/Inter-Bold.ttf"), "Inter", 700, PdfRendererBuilder.FontStyle.NORMAL, true);
            builder.toStream(out);
            builder.run();
            return out.toByteArray();
        } catch (IOException ex) {
            throw new ValidationException("The receipt could not be generated. Please try again.");
        }
    }

    /** The property heading, resolved by the caller from the property and owner. */
    public record ReceiptLetterhead(
        String propertyName,
        String address,
        String ownerPhone,
        String ownerEmail
    ) {}

    // Package-private for the receipt test, which reads the markup rather than
    // parsing PDF bytes back out.
    String buildXhtml(BillingCycleResponse cycle, ReceiptLetterhead letterhead) {
        // Paid On only when the bill actually IS paid. A cycle reverted from
        // PAID keeps its old paidAt, and "Unpaid" beside a paid date on a
        // document about money is a contradiction a tenant screenshots.
        Instant paidOn = cycle.status() == BillingCycleStatus.PAID ? cycle.paidAt() : null;

        // Everything itemised, so the rows and the total tell the same story.
        // The template's three fixed rows alone would leave Subtotal and Total
        // disagreeing with what is printed above them.
        List<BillingCycleLineItemResponse> extras = cycle.lineItems().stream()
                .filter(item -> item.type() == BillingCycleLineItemType.EXTRA_CHARGE)
                .filter(item -> item.settlementAction() != BillingLineSettlementAction.WAIVED)
                .toList();
        long itemised = extras.stream().mapToLong(BillingCycleLineItemResponse::amountPaise).sum();
        long unitemised = cycle.extraChargePaise() - itemised;

        // The first bill's starting deposit. The cycle has no field for it —
        // it exists only as a DEPOSIT line, folded into the total by the
        // recalculation — so reading extras alone printed a subtotal of
        // ₹11,600 above a total of ₹21,600. Same rule as the on-screen copy.
        List<BillingCycleLineItemResponse> deposits = cycle.lineItems().stream()
                .filter(item -> item.type() == BillingCycleLineItemType.DEPOSIT)
                .filter(item -> item.settlementAction() != BillingLineSettlementAction.WAIVED)
                .toList();
        long depositTotal = deposits.stream().mapToLong(BillingCycleLineItemResponse::amountPaise).sum();
        long subtotal = cycle.baseAmountPaise() + depositTotal + cycle.extraChargePaise() + cycle.lateFeeAmountPaise();

        StringBuilder charges = new StringBuilder();
        if (cycle.category() != BillingCycleCategory.ONE_OFF) {
            charges.append(row("Base Rent", money(cycle.baseAmountPaise()), false));
        }
        for (BillingCycleLineItemResponse deposit : deposits) {
            charges.append(row(deposit.label(), money(deposit.amountPaise()), false));
        }
        for (BillingCycleLineItemResponse extra : extras) {
            charges.append(chargeRow(extra.label(), extra.amountPaise()));
        }
        // Damages raised together share one bill (user, 2026-11-07), so the receipt says so.
        long damageCount = extras.stream().filter(extra -> DAMAGE_CHARGE.matcher(extra.label()).matches()).count();
        String damageNote = damageCount > 1
                ? "<div class=\"note\">This bill covers " + damageCount
                        + " damages raised together. Each line is one damage, with its DMG code under it.</div>"
                : "";
        if (unitemised > 0) {
            charges.append(row("Extra charges", money(unitemised), false));
        }
        charges.append(row("Late Fee", money(cycle.lateFeeAmountPaise()), false));
        charges.append(row("Discount", "- " + money(cycle.discountAmountPaise()), false));
        // A booking token the property already held, taken off the first bill (2026-10-28).
        // Money received, not a discount, so its own row: without it the total sat
        // below the discount by the token's amount with nothing printed to say why.
        long bookingToken = cycle.lineItems().stream()
                .filter(item -> item.type() == BillingCycleLineItemType.BOOKING_TOKEN)
                .filter(item -> item.status() == BillingCycleLineItemStatus.ADDED)
                .mapToLong(BillingCycleLineItemResponse::amountPaise)
                .sum();
        if (bookingToken > 0) {
            charges.append(row("Booking token received", "- " + money(bookingToken), false));
        }

        // Each line behind its filled black icon, as the app's receipt (user, 2026-11-27).
        StringBuilder contact = new StringBuilder();
        if (notBlank(letterhead.address())) {
            contact.append(contactLine(ADDRESS_ICON_SRC, escape(letterhead.address())));
        }
        if (notBlank(letterhead.ownerPhone())) {
            contact.append(contactLine(PHONE_ICON_SRC, escape(phone(letterhead.ownerPhone()))));
        }
        if (notBlank(letterhead.ownerEmail())) {
            contact.append(contactLine(EMAIL_ICON_SRC, escape(letterhead.ownerEmail())));
        }

        String billDetails = detailRow("Bill Number", cycle.referenceCode(), true)
                + detailRow(cycle.category() == BillingCycleCategory.ONE_OFF ? "Bill name" : "Bill Cycle", billTitle(cycle), false)
                + detailRow("Generated On", date(cycle.createdAt()), false)
                + detailRow("Due Date", date(cycle.rentDueDate()), false)
                + detailRow("Bill Status", humanize(cycle.status().name()), false)
                + detailRow("Paid On", date(paidOn), false);
        String billTo = detailRow("Name", cycle.tenantNameSnapshot(), false)
                + detailRow("Tenancy ID", cycle.tenancyReferenceCode(), true)
                + detailRow("Phone", notBlank(cycle.tenantPhone()) ? phone(cycle.tenantPhone()) : null, false)
                + (notBlank(cycle.tenantEmail()) ? detailRow("Email", cycle.tenantEmail(), false) : "")
                + detailRow("Room No", cycle.roomNumber(), false);

        return """
            <?xml version="1.0" encoding="UTF-8"?>
            <!DOCTYPE html>
            <html xmlns="http://www.w3.org/1999/xhtml">
            <head>
              <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
              <style>
                @page { size: A4; margin: 30px 34px 32px; }
                * { box-sizing: border-box; font-family: "Inter", sans-serif; color: #0c1734; }
                body { background: #ffffff; margin: 0; }
                img.indic { vertical-align: -0.25em; }

                table.letterhead { border-collapse: collapse; table-layout: fixed; width: 100%%; }
                table.letterhead td { padding: 0; vertical-align: middle; }
                td.brand { width: 92px; }
                td.who { padding-left: 12px; }
                td.motto { text-align: center; width: 126px; }
                .property-name { font-size: 27px; font-weight: 700; line-height: 1.16; margin-bottom: 5px; }
                .line { color: #4f5d78; font-size: 10.5px; line-height: 1.48; }
                img.name-icon { height: 22px; margin-right: 6px; vertical-align: -3px; width: 22px; }
                /* Centred in the building icon's 22px slot with its 6px gap after: the icons
                   stack in one column, the words start under the name (2026-11-27). */
                img.line-icon { height: 11px; margin-left: 5.5px; margin-right: 11.5px; vertical-align: -1px; width: 11px; }

                .brand-mark { margin: 0 auto; text-align: center; width: 78px; }
                img.brand-logo { display: block; height: 58px; margin: 0 auto; width: 58px; }
                .brand-caption { font-size: 5.5px; font-weight: 700; letter-spacing: .9px; margin-top: 4px; white-space: nowrap; }
                .motto-line { font-size: 8px; font-weight: 700; letter-spacing: 2.8px; line-height: 1.7; }
                .motto-rule { background: #b68418; height: 2px; margin: 5px auto 0; width: 36px; }

                h1.title { font-size: 31px; font-weight: 700; margin: 42px 0 30px; text-align: center; }

                .party + .party { margin-top: 14px; }
                .box { border: 1px solid #c9dcf2; border-radius: 7px; overflow: hidden; }
                table.detail, table.grid { border-collapse: collapse; table-layout: fixed; width: 100%%; }
                table.detail th, table.grid th, .summary-head { background: #e6f1ff; font-size: 17px; font-weight: 700; padding: 13px 15px; text-align: left; }
                table.detail td { border-top: 1px solid #c9dcf2; font-size: 11.5px; padding: 10px 12px; vertical-align: middle; }
                table.detail td.label { background: #f0f6ff; color: #4f5d78; width: 39%%; }
                table.detail td.value { border-left: 1px solid #c9dcf2; font-weight: 700; overflow-wrap: break-word; width: 61%%; }
                table.detail td.code { font-size: 10.5px; white-space: nowrap; }

                .charges { margin-top: 26px; }
                table.grid th { border-right: 1px solid #c9dcf2; font-size: 15px; }
                table.grid th:last-child { border-right: 0; width: 34%%; }
                table.grid td { border-top: 1px solid #c9dcf2; font-size: 12px; padding: 11px 15px; }
                table.grid td.amt { width: 34%%; }
                .charge-reference { color: #4f5d78; font-size: 10px; margin-top: 3px; }

                .summary { margin-top: 22px; }
                .summary-head { border-bottom: 1px solid #c9dcf2; }
                .summary table.grid td.amt { text-align: right; }
                .summary table.grid tr.total td { font-size: 18px; font-weight: 700; padding-bottom: 15px; padding-top: 15px; }
                .summary table.grid tr.total td.amt { font-size: 25px; }

                .note { color: #4f5d78; font-size: 11px; margin-top: 28px; }
                .folio { color: #a7b0c0; font-size: 9px; margin-top: 28px; text-align: right; }
              </style>
            </head>
            <body>
              <table class="letterhead">
                <tr>
                  <td class="brand">
                    <div class="brand-mark">
                      <img class="brand-logo" alt="Khatiyan" src="%s"/>
                      <div class="brand-caption">COMFORT LIVES HERE</div>
                    </div>
                  </td>
                  <td class="who">
                    <div class="property-name"><img class="name-icon" alt="" src="%s"/>%s</div>
                    %s
                  </td>
                  <td class="motto">
                    <div class="motto-line">SAFE SPACES</div>
                    <div class="motto-line">HAPPIER DAYS</div>
                    <div class="motto-rule"></div>
                  </td>
                </tr>
              </table>

              <h1 class="title">Tenancy Bill Receipt</h1>

              <div class="box party">
                <table class="detail">
                  <tr><th colspan="2">Bill Details</th></tr>
                  %s
                </table>
              </div>
              <div class="box party">
                <table class="detail">
                  <tr><th colspan="2">Bill To</th></tr>
                  %s
                </table>
              </div>

              <div class="box charges">
                <table class="grid">
                  <tr><th>Charges (Incl. Taxes)</th><th>Amount</th></tr>
                  %s
                </table>
              </div>

              <div class="box summary">
                <div class="summary-head">Summary</div>
                <table class="grid">
                  %s
                  %s
                </table>
              </div>

              %s
              <div class="folio">01</div>
            </body>
            </html>
            """.formatted(
                LOGO_SRC,
                PROPERTY_ICON_SRC,
                IndicTextImage.html(blankToDash(letterhead.propertyName()), true),
                contact.toString(),
                billDetails,
                billTo,
                charges.toString(),
                row("Subtotal", money(subtotal), false),
                row("Total Amount Due", money(cycle.totalAmountPaise()), true),
                // Nothing to ask for once it is settled. Asking for payment on a
                // receipt for money already received is the line a tenant replies to.
                damageNote + (paidOn == null
                    ? "<div class=\"note\">Please make the payment by the due date. Thank you for your support.</div>"
                    : ""));
    }

    private static String row(String label, String amount, boolean strong) {
        return row(label, null, amount, strong);
    }

    private static String row(String label, String reference, String amount, boolean strong) {
        String rowClass = strong ? " class=\"total\"" : "";
        String referenceLine = reference == null ? "" : "<div class=\"charge-reference\">" + escape(reference) + "</div>";
        return "<tr" + rowClass + "><td>" + escape(label) + referenceLine + "</td><td class=\"amt\">"
                + escape(amount) + "</td></tr>";
    }

    /** The same two-line damage charge as the on-screen receipt, without changing its stored label. */
    private static String chargeRow(String label, long amountPaise) {
        Matcher damage = DAMAGE_CHARGE.matcher(label);
        return damage.matches()
                // The level is left out for a damage recorded without one (2026-11-07).
                ? row("Damage: " + damage.group(2) + (damage.group(3) == null ? "" : " - " + damage.group(3))
                        + (damage.group(4) == null ? "" : damage.group(4)), "(" + damage.group(1) + ")", money(amountPaise), false)
                : row(electricityName(label, true).orElse(label), money(amountPaise), false);
    }

    /** The bill's name, or (asCharge) the charge row's "Electricity charge (…). 2 nights". */
    private static Optional<String> electricityName(String label, boolean asCharge) {
        Matcher power = ELECTRICITY_CHARGE.matcher(label);
        if (!power.matches()) {
            return Optional.empty();
        }
        String name = (asCharge ? "Electricity charge (" : "Electricity bill (") + power.group(1) + " – " + power.group(2) + ")";
        String nights = power.group(3);
        return Optional.of(asCharge && nights != null
                ? name + ". " + nights + ("1".equals(nights) ? " night" : " nights")
                : name);
    }

    private static String detailRow(String label, String value, boolean code) {
        return "<tr><td class=\"label\">" + escape(label) + "</td><td class=\"value"
                + (code ? " code" : "") + "\">" + escape(blankToDash(value)) + "</td></tr>";
    }

    /** Rent cycles are numbered; damage has a short bill name, with item details in the charges table. */
    private static String billTitle(BillingCycleResponse cycle) {
        if (cycle.cycleNumber() != null) {
            return "Rent cycle #" + cycle.cycleNumber();
        }
        String label = cycle.lineItems().isEmpty() ? "One-off bill" : cycle.lineItems().get(0).label();
        Matcher damage = DAMAGE_CHARGE.matcher(label);
        return damage.matches() ? "Damage bill" : electricityName(label, false).orElse(label);
    }

    private static String money(long paise) {
        // Grouped the Indian way — 12,34,567.00, not 1,234,567.00 — because the
        // reader is Indian and the app formats it that way everywhere else.
        String whole = String.valueOf(Math.abs(paise) / 100);
        String fraction = String.format("%02d", Math.abs(paise) % 100);
        StringBuilder grouped = new StringBuilder();
        int len = whole.length();
        for (int i = 0; i < len; i++) {
            grouped.append(whole.charAt(i));
            int fromEnd = len - 1 - i;
            if (fromEnd > 0 && (fromEnd == 3 || (fromEnd > 3 && (fromEnd - 3) % 2 == 0))) {
                grouped.append(',');
            }
        }
        return (paise < 0 ? "-₹" : "₹") + grouped + "." + fraction;
    }

    private static String phone(String raw) {
        String digits = raw.replaceAll("\\D", "");
        if (digits.length() < 10) {
            return raw.trim();
        }
        String local = digits.substring(digits.length() - 10);
        return "+91 " + local.substring(0, 5) + " " + local.substring(5);
    }

    private static String date(LocalDate value) {
        return value == null ? "" : escape(DATE.format(value));
    }

    private static String date(Instant value) {
        return value == null ? "" : escape(DATE.format(value.atZone(IST).toLocalDate()));
    }

    private static String humanize(String token) {
        String[] parts = token.toLowerCase(Locale.ENGLISH).split("_");
        StringBuilder out = new StringBuilder();
        for (String part : parts) {
            if (part.isEmpty()) {
                continue;
            }
            if (!out.isEmpty()) {
                out.append(' ');
            }
            out.append(Character.toUpperCase(part.charAt(0))).append(part.substring(1));
        }
        return out.toString();
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    private static String blankToDash(String value) {
        return notBlank(value) ? value : "—";
    }

    /**
     * XML-escaped, including apostrophes.
     *
     * <p>Stricter than HTML escaping because the renderer parses XHTML: an
     * unescaped {@code &} in a property name is a parse error, not a stray
     * ampersand — and "Ram & Sons PG" is a perfectly ordinary property name.
     */
    private static String escape(String value) {
        if (value == null) {
            return "";
        }
        // Text holding an Indian script is drawn as an inline image (2026-11-25): the
        // engine cannot join its letters. Everything else is escaped as before.
        return IndicTextImage.html(value, false);
    }

    /** A classpath PNG inlined as a data URI, as the logo is. */
    private static String pngDataUri(String path) {
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(resourceBytes(path));
    }

    /** One letterhead line: its icon, then the (already escaped) text. */
    private static String contactLine(String iconSrc, String escapedText) {
        return "<div class=\"line\"><img class=\"line-icon\" alt=\"\" src=\"" + iconSrc + "\"/>" + escapedText + "</div>";
    }

    private static byte[] resourceBytes(String path) {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return in.readAllBytes();
        } catch (IOException ex) {
            throw new IllegalStateException("Receipt image missing from the classpath: " + path, ex);
        }
    }

    private static InputStream font(String path) {
        try {
            return new ClassPathResource(path).getInputStream();
        } catch (IOException ex) {
            throw new IllegalStateException("Receipt font missing from the classpath: " + path, ex);
        }
    }
}
