import smtplib
from email.message import EmailMessage

from app.core.config import settings
from app.core.logging_config import get_logger

logger = get_logger("mailer")


def _smtp_ready() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)


def _from_address() -> str:
    return (settings.SMTP_FROM or settings.SMTP_USER or "no-reply@cuure.health").strip()


def _patient_html(name: str, doctor_name: str, date: str, slot: str, mode: str) -> str:
    return f"""
    <html>
      <body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;padding:32px 16px;">
          <tr><td align="center">
            <table width="520" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:14px;border:1px solid #E2E8F0;overflow:hidden;">
              <tr>
                <td style="background:#1E3A8A;padding:24px 28px;">
                  <div style="color:#FFFFFF;font-size:20px;font-weight:700;letter-spacing:-0.3px;">Cuure</div>
                  <div style="color:rgba(255,255,255,0.75);font-size:13px;margin-top:4px;">Appointment confirmed</div>
                </td>
              </tr>
              <tr>
                <td style="padding:28px;">
                  <p style="margin:0 0 12px;color:#0F172A;font-size:15px;">Hi <b>{name}</b>,</p>
                  <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.5;">
                    Your appointment with <b>{doctor_name}</b> is confirmed.
                  </p>
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#EFF6FF;border-radius:10px;padding:4px;">
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Date</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{date}</td></tr>
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Time</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{slot}</td></tr>
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Mode</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{mode}</td></tr>
                  </table>
                  <p style="margin:20px 0 0;color:#94A3B8;font-size:12px;line-height:1.4;">
                    If you need to reschedule, reply to this email or contact support in the app.
                  </p>
                </td>
              </tr>
            </table>
          </td></tr>
        </table>
      </body>
    </html>
    """


def _doctor_html(doctor_name: str, patient_name: str, date: str, slot: str, mode: str) -> str:
    return f"""
    <html>
      <body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;padding:32px 16px;">
          <tr><td align="center">
            <table width="520" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:14px;border:1px solid #E2E8F0;overflow:hidden;">
              <tr>
                <td style="background:#1E3A8A;padding:24px 28px;">
                  <div style="color:#FFFFFF;font-size:20px;font-weight:700;">Cuure</div>
                  <div style="color:rgba(255,255,255,0.75);font-size:13px;margin-top:4px;">New appointment</div>
                </td>
              </tr>
              <tr>
                <td style="padding:28px;">
                  <p style="margin:0 0 12px;color:#0F172A;font-size:15px;">Hi <b>{doctor_name}</b>,</p>
                  <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.5;">
                    A new patient appointment has been booked.
                  </p>
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;border-radius:10px;">
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Patient</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{patient_name}</td></tr>
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Date</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{date}</td></tr>
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Time</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{slot}</td></tr>
                    <tr><td style="padding:12px 16px;color:#64748B;font-size:13px;">Mode</td>
                        <td style="padding:12px 16px;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">{mode}</td></tr>
                  </table>
                </td>
              </tr>
            </table>
          </td></tr>
        </table>
      </body>
    </html>
    """


def _send_email(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> bool:
    to_email = (to_email or "").strip()
    if not to_email:
        logger.warning("Email skipped: recipient is empty")
        return False

    if not _smtp_ready():
        logger.warning(
            "Email skipped: SMTP not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD in backend/.env"
        )
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = _from_address()
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    logger.info("Sending email to=%s subject=%s", to_email, subject)
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        logger.info("Confirmation email sent to %s", to_email)
        return True
    except Exception:
        logger.exception("Failed to send email to %s", to_email)
        return False


def send_booking_confirmation_emails(
    *,
    doctor_email: str,
    doctor_name: str,
    patient_email: str,
    patient_name: str,
    date: str,
    slot: str,
    mode: str,
) -> None:
    logger.info(
        "Confirmation emails started patient=%s doctor=%s date=%s slot=%s",
        patient_email,
        doctor_email or "(none)",
        date,
        slot,
    )
    subject = f"Booking confirmed — {date} · {slot}"

    patient_text = (
        f"Hi {patient_name},\n\n"
        f"Your appointment with {doctor_name} is confirmed.\n"
        f"Date: {date}\n"
        f"Time: {slot}\n"
        f"Mode: {mode}\n\n"
        f"— Cuure.health\n"
    )
    doctor_text = (
        f"Hi {doctor_name},\n\n"
        f"A new appointment has been booked.\n"
        f"Patient: {patient_name}\n"
        f"Date: {date}\n"
        f"Time: {slot}\n"
        f"Mode: {mode}\n\n"
        f"— Cuure.health\n"
    )

    patient_ok = (
      _send_email(
        to_email=patient_email,
        subject=subject,
        text_body=patient_text,
        html_body=_patient_html(patient_name, doctor_name, date, slot, mode),
      )
      if patient_email
      else False
    )
    doctor_ok = (
      _send_email(
        to_email=doctor_email,
        subject=f"New appointment — {date} · {slot}",
        text_body=doctor_text,
        html_body=_doctor_html(doctor_name, patient_name, date, slot, mode),
      )
      if doctor_email
      else False
    )

    logger.info(
        "Confirmation emails finished (patient=%s, doctor=%s)",
        "sent" if patient_ok else "failed/skipped",
        "sent" if doctor_ok else "failed/skipped",
    )
