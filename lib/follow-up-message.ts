import type { SalesAction } from "./sales-action";

export type FollowUpTarget = {
  id: string;
  title: string;
  customer_name: string | null;
  customer_phone?: string | null;
  action?: SalesAction | null;
  through?: string;
};

export function followUpMessage({ customer_name, action }: FollowUpTarget) {
  const name = customer_name?.trim();
  const hello = name ? "Hi " + name + ", " : "Hi, ";
  switch (action?.label) {
    case "Revise estimate": return hello + "thanks for your feedback on the estimate. Is there anything else you’d like me to change before I send the revised version?";
    case "Follow up": return hello + "have you had a chance to review the estimate? I can walk you through the pricing or adjust the selection.";
    case "Record outcome":
    case "View approval": return hello + "thanks for approving the estimate. When would be a good time to discuss the next steps?";
    case "Prepare estimate":
    case "Finish draft": return hello + "I’m preparing your estimate. Is there anything you’d like to add or change before I send it?";
    case "Review options": return hello + "I can suggest a few alternatives. Is there a finish, size or budget you’d like me to keep in mind?";
    case "Check delivery": return hello + "did you receive the link to your showroom selections? I can send it again if needed.";
    case "Read notes": return hello + "thanks for your note about the selection. Would you prefer to discuss it here or over a call?";
    default: return hello + "how are you getting on with your showroom selections? I can help compare options or prepare an estimate.";
  }
}

// A local number alone doesn't identify a country. Let WhatsApp offer a contact picker.
export function whatsappNumber(phone?: string | null) {
  const number = phone?.trim().replace(/[\s().-]/g, "").replace(/^00/, "+");
  return number && /^\+[1-9]\d{6,14}$/.test(number) ? number.slice(1) : "";
}

export function whatsappDraft(phone: string, message: string) {
  return "https://wa.me/" + whatsappNumber(phone) + "?text=" + encodeURIComponent(message.trim());
}
