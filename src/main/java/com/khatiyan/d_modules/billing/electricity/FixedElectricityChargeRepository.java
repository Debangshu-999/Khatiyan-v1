package com.khatiyan.d_modules.billing.electricity;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FixedElectricityChargeRepository extends JpaRepository<FixedElectricityCharge, UUID> {

    boolean existsByTenancyIdAndPeriodEnd(UUID tenancyId, LocalDate periodEnd);

    List<FixedElectricityCharge> findTop60ByPropertyIdOrderByPeriodEndDescCreatedAtDesc(UUID propertyId);
}
