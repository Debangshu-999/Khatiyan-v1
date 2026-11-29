package com.khatiyan.d_modules.billing.electricity;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PropertyElectricitySettingsRepository extends JpaRepository<PropertyElectricitySettings, UUID> {

    List<PropertyElectricitySettings> findByMode(ElectricityMode mode);
}
