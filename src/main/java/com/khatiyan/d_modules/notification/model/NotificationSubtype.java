package com.khatiyan.d_modules.notification.model;

/**
 * Specific event flavour within a {@link NotificationCategory}. The frontend
 * uses this to decide which screen the notification should deep-link into
 * (e.g. CONCERN_RAISED vs CONCERN_RESOLVED open different destinations) and
 * which structured fields to read from the {@code data} payload.
 *
 * <p>Names are stable wire identifiers — when a value is added here, the
 * frontend's switch on subtype gets an extra branch but existing clients
 * fall through to a default presentation.
 */
public enum NotificationSubtype {

    // Auth lifecycle.
    USER_REGISTERED,
    PIN_CHANGED,
    NEW_DEVICE_SIGNED_IN,

    // Tenancy lifecycle.
    /**
     * A tenancy was created and is waiting on the tenant's signature.
     *
     * <p>Not the same as {@link #TENANCY_STARTED}, which is what it used to be
     * sent as. Nothing has started: the bed is reserved, the agreement is
     * unsigned and billing has not begun.
     */
    TENANT_ONBOARDED,

    TENANCY_STARTED,
    TENANCY_ENDED,
    /** A stay passed its checkout date with nobody having ended it. Sent once, when it becomes pending exit. */
    TENANCY_PENDING_EXIT,
    /**
     * A booked stay cannot start because its bed is not free yet: a pending
     * exit nobody ended, or a room change that has not run. Sent once per booking.
     */
    FUTURE_BOOKING_BLOCKED,
    // A post-visit booking is due to start and the bed it booked is still
    // occupied (2026-10-10). About the booking that is waiting: the stay in
    // the way has TENANCY_PENDING_EXIT of its own.
    BOOKED_BED_NOT_FREE,
    /** The owner gave a pending stay's tenant more verification attempts. */
    VERIFICATION_ATTEMPTS_ADDED,
    /**
     * A pending tenancy cancelled before it ever started.
     *
     * <p>One subtype for all three routes. Which route it was travels in the
     * payload and in the sentence, because a reader wants the difference in
     * words rather than as a category they have to learn.
     */
    TENANCY_CANCELLED,
    TENANCY_ROOM_TRANSFERRED,

    // A tenant declared, changed or cancelled a stay out (2026-11-08).
    TENANCY_STAY_OUT_DECLARED,
    TENANCY_STAY_OUT_CHANGED,
    TENANCY_STAY_OUT_CANCELLED,

    // Tenancy exit request workflow.
    TENANCY_EXIT_REQUESTED,
    TENANCY_EXIT_APPROVED,
    TENANCY_EXIT_REJECTED,
    TENANCY_EXIT_CANCELLED,
    TENANCY_ROOM_CHANGE_REQUESTED,
    TENANCY_ROOM_CHANGE_APPROVED,
    TENANCY_ROOM_CHANGE_REJECTED,
    TENANCY_ROOM_CHANGE_EXECUTED,
    TENANCY_ROOM_CHANGE_EXECUTION_FAILED,
    // A tenant disputed items on their move-in checklist, and management's answer (2026-11-21).
    MOVE_IN_CHECKLIST_DISPUTED,
    MOVE_IN_CHECKLIST_RESOLVED,
    // Management reminded of an unanswered dispute every 8 hours, and the checklist
    // confirmed with the tenant's version when 48 hours pass unanswered (2026-11-27).
    MOVE_IN_CHECKLIST_DISPUTE_REMINDER,
    MOVE_IN_CHECKLIST_LAPSED,
    TENANCY_EXIT_EXECUTED,
    // Scheduled exits were removed on 2026-09-12. Nothing sends this any more,
    // but notifications already stored with it must still load.
    TENANCY_EXIT_SCHEDULE_FAILED,
    TENANCY_EXIT_EXPIRED,
    TENANCY_EXIT_WITHDRAWAL_REQUESTED,
    TENANCY_EXIT_WITHDRAWAL_APPROVED,
    TENANCY_EXIT_WITHDRAWAL_REJECTED,
    TENANCY_AGREEMENT_EXPIRY_APPROACHING,

    // Concern (ticket) workflow.
    CONCERN_RAISED,
    CONCERN_ASSIGNED,
    CONCERN_UNDER_REVIEW,
    CONCERN_IN_PROGRESS,
    CONCERN_RELEASED,
    CONCERN_RESOLVED,
    CONCERN_REOPENED,
    // Escalated, taken up and not resolved: three times a day (2026-11-27).
    CONCERN_ESCALATION_REMINDER,

    // Notice publication.
    NOTICE_PUBLISHED,

    // Food: one of today's meals was pushed later (2026-09-28).
    FOOD_MEAL_DELAYED,
    // Food: a dish off or back on one day's meal, a plan's weekly menu, and
    // the meal timetable changed (P1.5.h, 2026-11-08).
    FOOD_DISH_UNAVAILABLE,
    FOOD_DISH_AVAILABLE,
    FOOD_MENU_CHANGED,
    FOOD_MEAL_TIMINGS_CHANGED,

    // Property management.
    MANAGER_ASSIGNED,
    MANAGER_REMOVED,

    // Room lifecycle (management-facing).
    ROOM_MAINTENANCE_STARTED,
    ROOM_MAINTENANCE_ENDED,
    ROOM_DEACTIVATED,
    ROOM_REACTIVATED,

    // Staff lifecycle (management-facing) + personal employment updates.
    STAFF_ADDED,
    STAFF_REMOVED,
    MANAGER_EMPLOYMENT_UPDATED,

    // Billing cycles + line edits + payment outcomes.
    BILLING_CYCLE_GENERATED,
    BILLING_CYCLE_CANCELLED,
    BILLING_LATE_FEE_APPLIED,
    BILLING_LINE_ITEM_CHANGED,
    // Damage records naming a tenant (2026-10-29).
    DAMAGE_RECORDED,
    DAMAGE_RECORD_UPDATED,
    DAMAGE_RECORD_REMOVED,
    PAYMENT_SUCCEEDED,
    PAYMENT_FAILED,
    // Owner-facing: rent was collected but could not be deposited to their bank.
    PAYOUT_FAILED,

    // A tenant says they paid by UPI and is waiting to be believed. RAISED is
    // the owner's to act on; REJECTED is the tenant's answer when the owner
    // could not find the money. There is no APPROVED: verifying a claim marks
    // the bill paid, which already notifies the tenant.
    PAYMENT_CLAIM_RAISED,
    PAYMENT_CLAIM_REJECTED,

    // Expense budget (management-facing): the recurring default was edited, a
    // monthly raise was added, or month-to-date spend crossed a threshold.
    BUDGET_UPDATED,
    BUDGET_RAISED,
    BUDGET_APPROACHING,
    BUDGET_EXCEEDED,

    // Management nudged a tenant. Carries no body of its own worth storing —
    // the push text is the message, and the record lives in the nudge module.
    NUDGE_RECEIVED,

    // Enquiries from a property's public profile.
    ENQUIRY_RECEIVED,
    ENQUIRY_ANSWERED,
    /** An enquiry was given to this person: by the system's turn, or by the owner. */
    ENQUIRY_ASSIGNED,
    /** The owner assigns each enquiry, and some are still waiting. Sent once a day. */
    ENQUIRY_UNASSIGNED,
    /** The enquirer replied on the enquiry chat, which answers the enquiry. Told to its handler. */
    ENQUIRY_CHAT_REPLIED,
    /** The property closed the enquiry. Told to the enquirer, in neutral words. */
    ENQUIRY_CLOSED,
    /** The enquirer took back a Not interested. Told to the handler, or the owner. */
    ENQUIRY_MIND_CHANGED,
    /** A visit was booked. Sent to whichever side did not book it. */
    VISIT_SCHEDULED,
    /** A visit was moved. Sent to whichever side did not move it. */
    VISIT_RESCHEDULED,
    /** A visit was cancelled. Sent to whichever side did not cancel it. */
    VISIT_CANCELLED,
    /** To the visitor at 10 am the day before: they can still reschedule today (2026-10-04). */
    VISIT_REMINDER_DAY_BEFORE,
    /** To the visitor two hours before their slot: they can still change slots. */
    VISIT_REMINDER_TODAY,
    /** To the owner and every manager at 7 am: how many people are visiting today. */
    VISITORS_TODAY,
    /** To the owner and every manager 15 minutes before a slot: who is coming, mark their attendance. */
    VISIT_SLOT_STARTING,
    /** To the owner and every manager: a visitor said they are running late. */
    VISITOR_RUNNING_LATE,
    /** To the owner and every manager when a slot ends: attendance was not marked for some visitors. */
    VISIT_ATTENDANCE_NOT_MARKED,
    /** A visitor was checked in. Told to the visitor, the owner and every manager, each in their own words. */
    VISIT_CHECKED_IN,
    /**
     * To the visitor, three hours after check-in: how to book a stay from the
     * visit. Sent only to someone with no verified email, who gets a mail
     * otherwise (2026-10-18).
     */
    VISIT_AFTER_BOOK_A_STAY,

    // To the tenant about their own booking, each with a mail beside it (2026-10-18).
    /** The property confirmed the booking: what happens next. */
    BOOKING_CONFIRMED,
    /** The tenant's one move of the move-in date, by up to seven days. */
    BOOKING_DATE_MOVED,
    /** At 10 am the day before the move-in date. */
    BOOKING_MOVE_IN_TOMORROW,
    /** Cancelled by either side. */
    BOOKING_CANCELLED,
    /** Ran out: an unanswered request, or a token not paid in time. */
    BOOKING_EXPIRED,
    /** Move-in day, and the booked bed is not free yet. Once. */
    BOOKING_BED_NOT_READY,
    // To the tenant before confirmation, push only, and the reminders (2026-10-19).
    /** The property's offer is waiting on the tenant. */
    BOOKING_OFFER_RECEIVED,
    /** Rent agreed, the token due by its time. */
    BOOKING_TERMS_AGREED,
    /** The token's time runs out within twelve hours. */
    BOOKING_TOKEN_LAPSING,
    /** The property says it returned the token. */
    BOOKING_REFUND_SENT,
    /** The request runs out within a day and it is the tenant's turn. */
    BOOKING_YOUR_TURN,
    /** Tuesday and Friday after a visit: the booking window is open and nothing is booked. */
    BOOKING_BOOK_AFTER_VISIT,
    // To the property: the request's handler, or the owner and the booking access list (2026-10-19).
    /** The request runs out within a day and it is the property's turn. */
    BOOKING_REQUEST_YOUR_TURN,
    /** The tenant's offer has waited a day for an answer. */
    BOOKING_REQUEST_WAITING,
    /** A token claim has waited a day for an answer. */
    BOOKING_TOKEN_CLAIM_WAITING,
    /** A refund the property owes, each morning until it is sent. */
    BOOKING_REFUND_OWED,

    /**
     * Somebody wrote in a conversation.
     *
     * <p>Always PUSH_ONLY. A message owns its own screen with its own read
     * state, so a queue row would be the same thing read twice in two places
     * with two read marks — and the header badge would stop agreeing with the
     * chat list.
     */
    CHAT_MESSAGE_RECEIVED,
}
