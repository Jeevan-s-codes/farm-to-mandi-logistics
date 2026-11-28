package com.agrismart.backend.repository;

import com.agrismart.backend.model.UserAccount;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserAccount, Long> {
    Optional<UserAccount> findByPhoneAndPassword(String phone, String password);
}