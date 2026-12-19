import type { PasswordChangeLabels } from "@/components/auth/password-change-form";

/** Console and portal (French only). The workspace has its own FR/EN strings. */
export const passwordChangeLabelsFr: PasswordChangeLabels = {
  current: "Mot de passe actuel (celui reçu de l'administrateur)",
  next: "Nouveau mot de passe",
  confirm: "Nouveau mot de passe, une seconde fois",
  rules:
    "Au moins 12 caractères, avec une minuscule, une majuscule, un chiffre et un caractère spécial, sans votre nom ni votre adresse e-mail. Une phrase secrète rangée dans un gestionnaire de mots de passe convient bien.",
  submit: "Enregistrer mon mot de passe",
};

export const PASSWORD_CHANGE_ERRORS_FR = {
  current: "Mot de passe actuel incorrect.",
  invalid: "Le nouveau mot de passe ne convient pas :",
} as const;
