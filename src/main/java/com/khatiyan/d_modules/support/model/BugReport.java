package com.khatiyan.d_modules.support.model;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.khatiyan.c_shared.audit.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** One problem someone reported from the app (2026-11-28). */
@Entity
@Table(name = "bug_reports", schema = "support")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class BugReport extends BaseEntity {

    public static final int MIN_DESCRIPTION = 10;
    public static final int MAX_DESCRIPTION = 2000;
    public static final int MAX_PHOTOS = 3;

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "reference_code", nullable = false, updatable = false, length = 30)
    private String referenceCode;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "account_type", length = 20)
    private String accountType;

    @Column(name = "property_id")
    private UUID propertyId;

    @Column(name = "area_key", nullable = false, length = 40)
    private String areaKey;

    @Column(name = "area_label", nullable = false, length = 80)
    private String areaLabel;

    @Column(nullable = false, columnDefinition = "text")
    private String description;

    /** A list of strings: equal by value, so loading a row never marks it dirty. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "photo_urls", columnDefinition = "jsonb", nullable = false)
    private List<String> photoUrls = new ArrayList<>();

    @Column(name = "app_version", length = 40)
    private String appVersion;

    @Column(name = "device_model", length = 80)
    private String deviceModel;

    @Column(name = "os_version", length = 40)
    private String osVersion;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BugReportStatus status;

    /** A new report, as received. */
    public static BugReport receive(String referenceCode, UUID userId, String accountType, UUID propertyId,
            String areaKey, String areaLabel, String description, List<String> photoUrls,
            String appVersion, String deviceModel, String osVersion) {
        BugReport report = new BugReport();
        report.id = UUID.randomUUID();
        report.referenceCode = referenceCode;
        report.userId = userId;
        report.accountType = accountType;
        report.propertyId = propertyId;
        report.areaKey = areaKey;
        report.areaLabel = areaLabel;
        report.description = description;
        report.photoUrls = photoUrls == null ? new ArrayList<>() : new ArrayList<>(photoUrls);
        report.appVersion = appVersion;
        report.deviceModel = deviceModel;
        report.osVersion = osVersion;
        report.status = BugReportStatus.RECEIVED;
        return report;
    }
}
