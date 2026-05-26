const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API);

const otpEmailTemplate = (name, otp, type) => {
  const titles = {
    login: "Login Verification",
    verify_email: "Email Verification",
    reset_password: "Password Reset",
  };

  return `
  <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #f8fafc; border-radius: 12px;">
    <div style="text-align: center; margin-bottom: 24px;">
      <h1 style="color: #1e293b; font-size: 24px; margin: 0;">${titles[type] || "Verification"}</h1>
    </div>
    <div style="background: white; border-radius: 8px; padding: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <p style="color: #475569; font-size: 16px; margin: 0 0 16px;">Hi <strong>${name}</strong>,</p>
      <p style="color: #475569; font-size: 15px;">Your one-time password is:</p>
      <div style="text-align: center; margin: 24px 0;">
        <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #2563eb; background: #eff6ff; padding: 12px 24px; border-radius: 8px; display: inline-block;">
          ${otp}
        </span>
      </div>
      <p style="color: #94a3b8; font-size: 13px; text-align: center;">
        This OTP expires in <strong>${process.env.OTP_EXPIRY_MINUTES || 5} minutes</strong>.<br/>
        Do not share this code with anyone.
      </p>
    </div>
    <p style="color: #cbd5e1; font-size: 12px; text-align: center; margin-top: 16px;">
      If you didn't request this, please ignore this email.
    </p>
  </div>`;
};

const sendOTPEmail = async (toEmail, name, otp, type) => {
  const subjects = {
    login: "Your Login OTP",
    verify_email: "Verify Your Email",
    reset_password: "Password Reset OTP",
  };

  try {
    const { data, error } = await resend.emails.send({
      from: "onboarding@resend.dev",
      to: toEmail,
      subject: `${subjects[type] || "Your OTP"} - ${otp}`,
      html: otpEmailTemplate(name, otp, type),
    });

    if (error) {
      console.error("❌ Resend email error:", error);
      return { success: false, error };
    }

    console.log(`✅ OTP email sent to ${toEmail} | ID: ${data.id}`);
    return { success: true, id: data.id };
  } catch (err) {
    console.error("❌ Email send failed:", err.message);
    return { success: false, error: err.message };
  }
};

module.exports = { sendOTPEmail };
