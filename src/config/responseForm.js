// The client details form. EDIT THIS FILE to change the questions.
// Types: "text", "email", "number", "textarea", "select" (select needs "options").
// Each id is stored as-is in Firestore, so do not rename an id after responses come in.
export const RESPONSE_FORM = {
  title: "Your details",
  intro: "Please fill in the details below so we can prepare your plan.",
  thanks: "Thank you. Your details have been sent to your advisor.",
  questions: [
    { id: "name", label: "Full name", type: "text", required: true },
    { id: "email", label: "Email", type: "email", required: true },
    { id: "age", label: "Age", type: "number", required: false },
    { id: "goal", label: "What is your main financial goal?", type: "textarea", required: false },
    {
      id: "risk",
      label: "How would you describe your risk appetite?",
      type: "select",
      required: false,
      options: ["Low", "Medium", "High"],
    },
  ],
};
