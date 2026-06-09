import os
import smtplib
from email.message import EmailMessage


# ================= SMTP CONFIG =================
def _smtp_config():
    host = os.getenv("SMTP_HOST", "").strip()
    port = int(os.getenv("SMTP_PORT", "587"))
    username = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    use_tls = os.getenv("SMTP_USE_TLS", "true").strip().lower() in {"1", "true", "yes"}
    from_email = os.getenv("SMTP_FROM", username or "no-reply@medical-app.local").strip()
    return host, port, username, password, use_tls, from_email


# ================= PATIENT TEMPLATE =================
def _generate_patient_html(name, doctor_name, date, slot, mode):
    return f"""
    <html>
      <body style="font-family: Arial; background:#f4f6f8;">
        <table width="100%" align="center">
          <tr><td align="center">
            <table width="500" style="background:#fff; padding:20px; border-radius:10px;">
              
              <tr>
                <td align="center">
                  <h2>🏥 Cuure.health</h2>
                  <p>Appointment Confirmed</p>
                </td>
              </tr>

              <tr>
                <td>
                  <p>Hello <b>{name}</b>,</p>
                  <p>Your appointment is confirmed with <b>{doctor_name}</b>.</p>
                </td>
              </tr>

              <tr>
                <td>
                  <table width="100%">
                    <tr><td><b>Date:</b></td><td>{date}</td></tr>
                    <tr><td><b>Time:</b></td><td>{slot}</td></tr>
                    <tr><td><b>Mode:</b></td><td>{mode}</td></tr>
                  </table>
                </td>
              </tr>

              
              <tr>
                <td align="center" style="font-size:12px;color:#aaa;padding-top:20px;">
                  © 2026 Cuure.health
                </td>
              </tr>

            </table>
          </td></tr>
        </table>
      </body>
    </html>
    """


# ================= DOCTOR TEMPLATE =================
def _generate_doctor_html(doctor_name, patient_name, date, slot, mode):
    return f"""
    <html>
      <body style="font-family: Arial; background:#f4f6f8;">
        <table width="100%" align="center">
          <tr><td align="center">
            <table width="520" style="background:#fff; padding:24px; border-radius:10px;">
              
              <tr>
                <td align="center">
                  <h2>🏥 Cuure.health</h2>
                  <p>New Appointment Scheduled</p>
                </td>
              </tr>

              <tr>
                <td>
                  <p>Hello<b>{doctor_name}</b>,</p>
                  <p>A new patient appointment has been booked.</p>
                </td>
              </tr>

              <tr>
                <td style="background:#f9fbfd;padding:12px;border-radius:6px;">
                  <b>Patient:</b> {patient_name}
                </td>
              </tr>

              <tr>
                <td>
                  <table width="100%" style="margin-top:15px;">
                    <tr><td><b>Date:</b></td><td>{date}</td></tr>
                    <tr><td><b>Time:</b></td><td>{slot}</td></tr>
                    <tr><td><b>Mode:</b></td><td>{mode}</td></tr>
                  </table>
                </td>
              </tr>

            

              <tr>
                <td align="center" style="font-size:12px;color:#aaa;padding-top:20px;">
                  © 2026 Cuure.health
                </td>
              </tr>

            </table>
          </td></tr>
        </table>
      </body>
    </html>
    """


# ================= EMAIL SENDER =================
def _send_email(
    to_email,
    subject,
    body,
    name,
    doctor_name,
    date,
    slot,
    mode,
    is_doctor=False
):
    if not to_email:
        print("Email skipped: recipient is empty.")
        return

    host, port, username, password, use_tls, from_email = _smtp_config()

    if not host:
        print(f"WARNING: SMTP_HOST not configured. Email to {to_email} was not sent.")
        raise ValueError("SMTP_HOST environment variable is not set")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = to_email

    # plain text fallback
    msg.set_content(body)

    # HTML selection
    if is_doctor:
        html = _generate_doctor_html(doctor_name, name, date, slot, mode)
    else:
        html = _generate_patient_html(name, doctor_name, date, slot, mode)

    msg.add_alternative(html, subtype="html")

    try:
        with smtplib.SMTP(host, port, timeout=20) as server:
            if use_tls:
                server.starttls()

            if username:
                server.login(username, password)

            server.send_message(msg)

        print(f"Email sent to {to_email}")

    except Exception as e:
        print(f"SMTP ERROR - Failed to send email to {to_email}: {str(e)}")
        raise


# ================= MAIN FUNCTION =================
def send_booking_confirmation_emails(
    *,
    doctor_email,
    doctor_name,
    patient_email,
    patient_name,
    date,
    slot,
    mode,
):
    subject = f"Booking Confirmed - {date} {slot}"

    patient_body = f"""
Hello {patient_name},

Your appointment is confirmed with {doctor_name}.
Date: {date}
Time: {slot}
Mode: {mode}
"""

    doctor_body = f"""
Hello Dr. {doctor_name},

A new appointment has been booked.
Patient: {patient_name}
Date: {date}
Time: {slot}
Mode: {mode}
"""

    # Patient email
    _send_email(
        patient_email,
        subject,
        patient_body,
        patient_name,
        doctor_name,
        date,
        slot,
        mode,
        is_doctor=False
    )

    # Doctor email
    _send_email(
        doctor_email,
        subject,
        doctor_body,
        patient_name,   # important
        doctor_name,
        date,
        slot,
        mode,
        is_doctor=True
    )