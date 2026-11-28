package com.agrismart.backend.service;

import com.agrismart.backend.model.SmsNotification;
import com.agrismart.backend.repository.SmsNotificationRepository;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private final SmsNotificationRepository smsRepo;

    public NotificationService(SmsNotificationRepository smsRepo) {
        this.smsRepo = smsRepo;
    }

    public SmsNotification sendAlert(String phone, String channel, String eventType, String message) {
        return sendAlert(phone, channel, eventType, message, translateToKannada(eventType, message));
    }

    public SmsNotification sendAlert(String phone, String channel, String eventType, String message, String kannadaBody) {
        SmsNotification note = new SmsNotification();
        note.setRecipientPhone(phone != null ? phone : "N/A");
        note.setChannel(channel != null ? channel : "SMS");
        note.setEventType(eventType);
        note.setMessageBody(message);
        note.setKannadaBody(kannadaBody != null ? kannadaBody : translateToKannada(eventType, message));
        note.setStatus("SENT_GATEWAY_READY");
        return smsRepo.save(note);
    }

    private String translateToKannada(String eventType, String msg) {
        if ("RIDE_CONFIRMED".equalsIgnoreCase(eventType)) {
            return "ಕಿಸಾನ್‌ಶೇರ್: ನಿಮ್ಮ ಬೆಳೆ ಸಾಗಣೆ ವಾಹನ ದೃಢಪಟ್ಟಿದೆ (" + safeSnippet(msg) + ")";
        }
        if ("POOL_UPDATED".equalsIgnoreCase(eventType)) {
            return "ಕಿಸಾನ್‌ಶೇರ್ ಪೂಲ್ ಅಪ್‌ಡೇಟ್: ಹೊಸ ರೈತರು ಸೇರ್ಪಡೆಯಾಗಿದ್ದಾರೆ, ನಿಮ್ಮ ಬಾಡಿಗೆ ಕಡಿಮೆಯಾಗಿದೆ! " + safeSnippet(msg);
        }
        if ("SQUAD_OFFERED".equalsIgnoreCase(eventType)) {
            return "ಕೂಲಿ ಶಿಫ್ಟ್ ಆಹ್ವಾನ (5 km ಒಳಗೆ): " + safeSnippet(msg) + " — ಒಪ್ಪಿಕೊಳ್ಳಲು OTP ಬಳಸಿ.";
        }
        if ("CANCELLATION_RESPLIT".equalsIgnoreCase(eventType)) {
            return "ಪೂಲ್ ಬದಲಾವಣೆ ಸೂಚನೆ: ಒಬ್ಬ ರೈತರು ರದ್ದುಗೊಳಿಸಿದ್ದಾರೆ, ಪರಿಷ್ಕೃತ ಬಾಡಿಗೆ: " + safeSnippet(msg);
        }
        if ("WEATHER_RESCHEDULE".equalsIgnoreCase(eventType)) {
            return "ಹವಾಮಾನ ಬದಲಾವಣೆ: ನಿಮ್ಮ ಪೂಲ್ ಟ್ರಿಪ್ ಸುರಕ್ಷಿತವಾಗಿ ಹೊಸ ಸಮಯಕ್ಕೆ ಮುಂದೂಡಲಾಗಿದೆ. " + safeSnippet(msg);
        }
        if ("IVR_CALL".equalsIgnoreCase(eventType)) {
            return "ಧ್ವನಿ ಕರೆ (IVR): ಹತ್ತಿರದ ತೋಟದ ಕೊಯ್ಲು ಕೆಲಸಕ್ಕೆ 1 ಒತ್ತಿರಿ. " + safeSnippet(msg);
        }
        return "ಕಿಸಾನ್‌ಶೇರ್ ಸೂಚನೆ: " + safeSnippet(msg);
    }

    private String safeSnippet(String msg) {
        if (msg == null) return "";
        return msg.length() > 140 ? msg.substring(0, 140) : msg;
    }
}
