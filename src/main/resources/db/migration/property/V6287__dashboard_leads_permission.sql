-- Leads insights gets its own Dashboard permission (user, 2026-11-27). It was
-- open to every manager, so every active manager keeps View on it.

INSERT INTO property.manager_permissions (id, property_id, manager_user_id, resource, access_level, granted_by_user_id, granted_at)
SELECT gen_random_uuid(), pm.property_id, pm.manager_user_id, 'DASHBOARD_LEADS', 'VIEW', p.owner_id, now()
FROM property.property_managers pm
JOIN property.properties p ON p.id = pm.property_id
WHERE pm.is_active = true
ON CONFLICT (property_id, manager_user_id, resource) DO NOTHING;
