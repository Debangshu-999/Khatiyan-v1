package com.khatiyan.d_modules.chat.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Chat files are PDF, Word, Excel and CSV only (user, 2026-11-29). */
class ChatFileTypesTest {

    @Test
    void pdfWordExcelAndCsvAreAllowed() {
        for (String type : new String[] {
                "application/pdf",
                "application/msword",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.ms-excel",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "text/csv",
                "TEXT/CSV; charset=utf-8" }) {
            assertThat(ChatFileTypes.allowed(type)).as(type).isTrue();
        }
    }

    @Test
    void anythingElseIsRefused() {
        for (String type : new String[] { "text/plain", "application/zip", "image/png", "application/x-msdownload", "", null }) {
            assertThat(ChatFileTypes.allowed(type)).as(String.valueOf(type)).isFalse();
        }
    }
}
