export type RoleUtilisateur =
  | 'ADMINISTRATEUR'
  | 'VENDEUR'
  | 'CLIENT';

export interface UtilisateurConnecte {
  readonly id: string;
  readonly nom: string;
  readonly email: string;
  readonly role: RoleUtilisateur;
}

export interface IdentifiantsConnexion {
  readonly email: string;
  readonly mot_de_passe: string;
}

export interface JetonsAuthentification {
  readonly access: string;
  readonly refresh: string;
}

export interface ReponseConnexion extends JetonsAuthentification {
  readonly utilisateur: UtilisateurConnecte;
}

export interface ReponseDeconnexion {
  readonly detail: string;
}
