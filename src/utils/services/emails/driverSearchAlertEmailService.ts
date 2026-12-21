import { generateProfessionalEmail } from "../../email/templates/generateProfessionalEmail";
import { transportMail } from "../../email/transportMail";

export interface DriverSearchAlertEmailData {
  email: string;
  first_name: string;
  total: number;
  drivers: { name: string; detail: string }[];
  searchUrl: string;
}

const generateDriverSearchAlertData = (data: DriverSearchAlertEmailData) => ({
  type: "general" as const,
  tone: "info" as const,
  label: "Search alert",
  title: data.total === 1 ? "A new verified driver matches your search" : `${data.total} new verified drivers match your search`,
  recipientName: data.first_name,
  message: "Drivers who just passed our verification match a search you saved. They're open to work now - have a look before someone else hires them.",
  steps: data.drivers.map(driver => ({ title: driver.name, body: driver.detail, state: "done" as const })),
  buttonText: "See the drivers",
  buttonAction: data.searchUrl,
  note: "You get this because you saved a driver search. Remove the alert from your search page to stop these emails.",
});

export const createDriverSearchAlertEmail = (data: DriverSearchAlertEmailData) => {
  const react = generateProfessionalEmail(generateDriverSearchAlertData(data));

  return { react, subject: "New verified drivers match your search" };
};

export const sendDriverSearchAlertEmail = async (data: DriverSearchAlertEmailData): Promise<void> => {
  const { react, subject } = createDriverSearchAlertEmail(data);

  await transportMail({ email: data.email, subject, message: react });
};
