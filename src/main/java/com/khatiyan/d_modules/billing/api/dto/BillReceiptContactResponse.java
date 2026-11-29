package com.khatiyan.d_modules.billing.api.dto;

/**
 * The contact a bill receipt's letterhead prints (2026-11-27): the property
 * owner's phone and verified email, the same two the PDF carries. Either is
 * null when there is none to print.
 */
public record BillReceiptContactResponse(String phone, String email) {
}
