// WHAT: Définit les messages destinés aux patients et au personnel en français.
// NEEDS REVIEW BY A NATIVE FRENCH SPEAKER AT THE CLINIC
// COVERS: localisation française
// USES: translate.js
export default {
  'error.ERR_NOT_FOUND': 'Patient introuvable.', 'error.ERR_FORBIDDEN': 'Vous ne pouvez pas effectuer cette action.',
  'error.ERR_UNAUTHENTICATED': 'Authentification requise.', 'error.ERR_INTERNAL': 'Une erreur inattendue est survenue.',
  'page.search.title': 'Rechercher un patient', 'page.search.query': 'Rechercher des patients', 'page.search.none': 'Aucun patient trouvé',
  'page.register.title': 'Enregistrer un patient', 'page.detail.title': 'Dossier du patient', 'page.portal.title': 'Portail patient',
  'field.firstName': 'Prénom', 'field.lastName': 'Nom', 'field.dateOfBirth': 'Date de naissance',
  'field.sex': 'Sexe', 'field.phoneNumber': 'Téléphone', 'field.nextOfKinName': 'Nom du proche parent',
  'field.nextOfKinPhone': 'Téléphone du proche parent', 'field.villageNeighbourhood': 'Village / quartier',
  'field.emergencyContactName': "Nom du contact d'urgence", 'field.emergencyContactPhone': "Téléphone du contact d'urgence",
  'action.search': 'Rechercher', 'action.register': 'Enregistrer un patient', 'action.save': 'Enregistrer', 'action.edit': 'Modifier',
  'action.login': 'Se connecter', 'action.logout': 'Se déconnecter', 'group.identity': 'Identité', 'group.contact': 'Coordonnées',
  'group.nextOfKin': 'Proche parent (obligatoire)', 'group.emergencyContact': "Contact d'urgence (facultatif)",
  'status.ACTIVE': 'ACTIF', 'status.INACTIVE': 'INACTIF', 'status.DECEASED': 'DÉCÉDÉ',
  'notice.genericError': 'Une erreur inattendue est survenue.', 'notice.noPatient': 'Aucun patient trouvé.',
  'nav.language': 'Langue', 'validation.invalid': 'Veuillez corriger ce champ.', 'validation.summary': 'Veuillez corriger les champs indiqués.',
  'page.duplicate.title': 'Patients susceptibles d’être en double', 'page.duplicate.distinct': 'Je confirme qu’il s’agit d’une autre personne.',
  'page.photo.none': 'Aucune photo.', 'field.clinicId': 'Identifiant clinique', 'field.patientId': 'Identifiant patient',
  'field.address': 'Adresse', 'field.nationalIdNumber': 'Numéro national', 'field.insuranceNumber': 'Numéro d’assurance',
  'field.bloodGroup': 'Groupe sanguin', 'field.preferredLanguage': 'Langue préférée', 'field.status': 'Statut',
  'field.deactivationReason': 'Motif de désactivation', 'action.continue': 'Continuer', 'action.confirm': 'Confirmer',
  'action.card': 'Carte patient', 'action.deactivate': 'Désactiver', 'action.history': 'Historique',
  'history.unavailable': 'L’historique {category} est temporairement indisponible.',
  'language.en': 'Anglais', 'language.fr': 'Français',
  'portal.register': 'Créer un compte patient', 'portal.login': 'Se connecter au compte',
  'portal.verify': 'Vérifier le téléphone', 'portal.forgot': 'Réinitialiser le mot de passe', 'portal.edit': 'Modifier mes coordonnées',
  'portal.profile': 'Mon profil', 'portal.code': 'Code de vérification', 'portal.identifier': 'Identifiant clinique ou téléphone',
  'portal.password': 'Mot de passe', 'portal.newPassword': 'Nouveau mot de passe', 'portal.currentPassword': 'Mot de passe actuel',
  'portal.registerNotice': 'Créer un compte sur le portail patient.', 'portal.generic': 'Si le compte existe, les instructions seront envoyées.',
  'portal.save': 'Enregistrer les modifications', 'portal.photo': 'Télécharger une photo JPEG', 'portal.card': 'Carte patient numérique'
  ,'error.ERR_VALIDATION': 'Veuillez vérifier les informations saisies.', 'error.ERR_INVALID_CLINIC_ID_CHECK_DIGIT': 'L’identifiant clinique est invalide.',
  'error.ERR_DUPLICATE_CANDIDATES': 'Des dossiers correspondants sont possibles.',
  'error.ERR_STALE_DUPLICATE_SELECTION': 'Le patient sélectionné ne correspond plus aux critères. Vérifiez les dossiers actuels et réessayez.',
  'error.ERR_ALREADY_INACTIVE': 'Le patient est déjà inactif.',
  'error.ERR_DELETION_NOT_ALLOWED': 'Les dossiers patients ne peuvent pas être supprimés.', 'error.ERR_PAYLOAD_TOO_LARGE': 'Le fichier est trop volumineux.',
  'error.ERR_UNSUPPORTED_MEDIA_TYPE': 'Ce type de contenu n’est pas pris en charge.', 'error.ERR_ID_GENERATION_FAILED': 'Impossible d’enregistrer le patient.',
  'error.ERR_NOT_IMPLEMENTED': 'Cette opération n’est pas disponible.', 'error.ERR_SERVICE_UNAVAILABLE': 'Le service est temporairement indisponible.',
  'error.ERR_REGISTRATION_NOT_POSSIBLE': 'Veuillez vous présenter à la clinique.',
  'error.ERR_INVALID_CREDENTIALS': 'Identifiant ou mot de passe incorrect.', 'error.ERR_ACCOUNT_LOCKED': 'Ce compte est verrouillé.',
  'error.ERR_PHONE_NOT_VERIFIED': 'Vérifiez votre téléphone avant de vous connecter.', 'error.ERR_OTP_INVALID': 'Le code est invalide ou expiré.',
  'error.ERR_OTP_TOO_MANY_ATTEMPTS': 'Trop de tentatives de saisie du code.'
  ,'fieldError.REQUIRED': 'Ce champ est obligatoire.', 'fieldError.INVALID_FORMAT': 'Veuillez saisir une valeur valide.',
  'fieldError.TOO_LONG': 'Cette valeur est trop longue.', 'fieldError.FUTURE_DATE': 'La date ne peut pas être future.',
  'fieldError.TOO_OLD': 'La date dépasse la limite d’âge autorisée.', 'fieldError.INVALID_ENUM': 'Veuillez choisir une option valide.',
  'fieldError.UNKNOWN_FIELD': 'Ce champ n’est pas reconnu.', 'fieldError.READ_ONLY_FIELD': 'Ce champ ne peut pas être modifié.'
};
