import dotenv from "dotenv";
import brevo from "@getbrevo/brevo";

dotenv.config();

const getApiInstance = () => {
  const apiInstance = new brevo.TransactionalEmailsApi();

  if (process.env.BREVO_API_KEY) {
    apiInstance.setApiKey(
      brevo.TransactionalEmailsApiApiKeys.apiKey,
      process.env.BREVO_API_KEY
    );
  }

  return apiInstance;
};

const getSender = () => ({
  name: process.env.BREVO_SENDER_NAME || "Notes Sharing",
  email: process.env.BREVO_SENDER_EMAIL || "no-reply@example.com"
});

const buildBrevoErrorMessage = (error) => {
  const status = error?.status || error?.response?.statusCode;
  const body = error?.body;
  const responseText = error?.response?.text;

  if (body?.message) {
    return `Brevo request failed${status ? ` (${status})` : ""}: ${body.message}`;
  }

  if (typeof responseText === "string" && responseText.trim()) {
    return `Brevo request failed${status ? ` (${status})` : ""}: ${responseText.trim()}`;
  }

  if (error?.message) {
    return `Brevo request failed${status ? ` (${status})` : ""}: ${error.message}`;
  }

  return "Brevo request failed for an unknown reason.";
};

export const sendTransactionalEmail = async ({ to, subject, htmlContent }) => {
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) {
    console.log(`Skipping email "${subject}" because Brevo env values are missing.`);
    return;
  }

  const sender = getSender();
  const apiInstance = getApiInstance();
  const sendSmtpEmail = new brevo.SendSmtpEmail();
  sendSmtpEmail.subject = subject;
  sendSmtpEmail.htmlContent = htmlContent;
  sendSmtpEmail.sender = sender;
  sendSmtpEmail.to = [{ email: to }];

  try {
    return await apiInstance.sendTransacEmail(sendSmtpEmail);
  } catch (error) {
    const detailedMessage = buildBrevoErrorMessage(error);
    console.error(detailedMessage, {
      sender: sender.email,
      to,
      subject
    });
    throw new Error(detailedMessage);
  }
};
