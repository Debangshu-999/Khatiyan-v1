-- A Dashboard permission per analytics division (user, 2026-11-27), so an owner
-- can show concern analytics and hide billing analytics. Until now a division
-- was visible to a manager holding any of the module permissions behind it. So
-- nobody loses what they see today, each manager is given View on a division's
-- Dashboard permission when they hold any of those module permissions now.

INSERT INTO property.manager_permissions (id, property_id, manager_user_id, resource, access_level, granted_by_user_id, granted_at)
SELECT gen_random_uuid(), grants.property_id, grants.manager_user_id, grants.dashboard, 'VIEW', p.owner_id, now()
FROM (
    SELECT DISTINCT mp.property_id, mp.manager_user_id,
           CASE
               WHEN mp.resource = 'BILLING_CYCLES' THEN 'DASHBOARD_BILLING'
               WHEN mp.resource IN ('PNL', 'EXPENSES', 'DEPOSITS') THEN 'DASHBOARD_FINANCE'
               WHEN mp.resource IN ('ROOMS', 'TENANCIES', 'EXIT_REQUESTS', 'FOOD') THEN 'DASHBOARD_TENANCY'
               WHEN mp.resource = 'CONCERNS' THEN 'DASHBOARD_CONCERNS'
           END AS dashboard
    FROM property.manager_permissions mp
    WHERE mp.resource IN ('BILLING_CYCLES', 'PNL', 'EXPENSES', 'DEPOSITS', 'ROOMS', 'TENANCIES', 'EXIT_REQUESTS', 'FOOD', 'CONCERNS')
) grants
JOIN property.properties p ON p.id = grants.property_id
ON CONFLICT (property_id, manager_user_id, resource) DO NOTHING;
