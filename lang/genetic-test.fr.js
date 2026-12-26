// Textes français de docs/genetic-test.html (« Comprendre mon test génétique »), lus par js/genetic-test.js.
// La version anglaise, lang/genetic-test.eng.js, a les mêmes clés : tests/patient-page/genetic_test.js le vérifie.
// Mots en gras : <b>…</b>. Les espaces insécables avant « ? », « : »… sont mises par la page.
var GENETIC_TEST_TEXT = window.GENETIC_TEST_TEXT || {};
GENETIC_TEST_TEXT.fr = {
	title: 'Comprendre mon test génétique',
	// bandeau du pied de page tant que les textes ne sont pas relus ; '' pour l'enlever
	draft: "Version d'essai : textes en cours de relecture.",
	scope: "Cette page explique le test en général. Elle ne remplace ni la consultation, ni le formulaire de consentement. Aucune de vos réponses n'est enregistrée ni envoyée.",
	sources: 'Sources',
	bar: {
		home: 'Accueil de GeneTree', other: 'English', change: 'Changer de situation', phone: 'Sur mon téléphone', print: 'Imprimer',
		consult: 'Mode consultation', read: 'Mode lecture', screens: 'Écrans', previous: 'Précédent', start: 'Accueil', next: 'Suivant', restart: 'Revenir au début'
	},
	phone: {
		title: 'Continuer sur mon téléphone', text: "Ouvrez l'appareil photo du téléphone et visez ce carré. La page s'ouvre au début, sans aucune information sur vous.",
		alt: "QR code de l'adresse écrite dessous", close: 'Fermer'
	},
	screens: { dna: "L'ADN", cancer: 'Cancer et hérédité', rare: 'Maladies rares', transmission: 'La transmission', test: 'Le test', results: 'Les résultats', choices: 'Mes choix' },

	start: {
		lead: "Quelques écrans pour comprendre ce que l'on cherche, ce que le résultat peut dire, et ce que vous pouvez choisir.",
		paths: {
			onco: ['Un cancer, chez moi ou dans ma famille', 'Je suis la première personne testée'],
			family: ['Une variation est déjà connue dans ma famille', "On cherche si je l'ai reçue"],
			rare: ['Une maladie rare', 'Pour moi ou pour mon enfant']
		},
		kept: "Rien de ce que vous touchez ici n'est enregistré.",
		cells: 'vos cellules', dna: "l'ADN qu'elles contiennent", variant: 'une variation',
		caption: 'Le test lit votre ADN et y cherche une variation qui peut compter pour votre santé.',
		alt: "Dans chaque cellule du corps se trouve l'ADN. Le test y cherche une variation."
	},

	dna: {
		title: "L'ADN est un texte que chaque cellule sait lire",
		levels: [
			['Le corps', 'Notre corps est fait de milliers de milliards de cellules.'],
			['La cellule', "Presque chaque cellule a un noyau. C'est là que se trouve l'ADN."],
			['Le chromosome', "L'ADN est rangé en 46 chromosomes : 23 reçus de la mère, 23 reçus du père."],
			['Le gène', "Un gène est un passage de l'ADN qui donne une instruction à la cellule. Nous en avons environ 20 000, chacun en deux copies le plus souvent."],
			['Les lettres', "L'ADN s'écrit avec quatre lettres : A, T, G, C. Une variation est une différence dans ce texte."]
		],
		zoom: 'Zoomer encore', mother: 'reçu de la mère', father: 'reçu du père', same: 'même gène', gene: 'un gène', usual: 'Texte habituel', changed: 'Avec une variation',
		examples: [['poisson', 'poison', 'Une lettre en moins, et le sens change.'], ['clé', 'clef', 'Le mot change, le sens reste le même.']],
		end: 'Nous avons tous des millions de variations. La plupart ne changent rien. Quelques-unes peuvent provoquer une maladie ou en augmenter le risque.'
	},

	cancer: {
		title: 'La plupart des cancers ne sont pas héréditaires',
		alt: 'Sur 100 cancers, 5 à 10 sont liés à une altération héréditaire',
		caption: '<b>100 cancers.</b> Entre <b class="v">5 et 10</b> sont liés à une altération génétique héréditaire (estimation de l\'INCa).',
		lead: 'Le plus souvent, un cancer vient de variations apparues au cours de la vie, dans quelques cellules seulement. Elles ne se transmettent pas aux enfants.',
		text: ['Dans certaines familles, une variation est présente dès la naissance, dans toutes les cellules. Elle augmente le risque de certains cancers. On parle de <b>prédisposition</b>.',
			"<b>Une prédisposition n'est pas une maladie.</b> Certaines personnes qui l'ont n'auront jamais de cancer."],
		more: "Qu'est-ce qui fait penser à une prédisposition ?",
		signs: ['Plusieurs cancers du même type, ou de types liés, du même côté de la famille', "Un cancer à un âge plus jeune que d'habitude", 'Plusieurs cancers chez la même personne', 'Certains types de cancer particuliers']
	},

	rare: {
		title: 'Quatre examens, du plus précis au plus large',
		caption: "Voici vos chromosomes, où l'ADN est rangé.", spot: 'La loupe montre le seul endroit lu.', wide: "En bleu soutenu, ce que l'examen lit.",
		simplified: 'Dessin simplifié : une seule copie de chaque chromosome, tailles grossies.',
		alt: "Les chromosomes, avec la partie lue par l'examen en couleur", missing: 'morceau manquant', letter: 'une lettre changée',
		sees: 'Il voit', misses: 'Il voit mal', incidental: 'Résultat incident',
		exams: {
			target: { name: 'Test ciblé', lead: 'On relit une seule phrase, là où on pense trouver la réponse.', sees: 'Un gène précis, choisi selon les signes ou une variation déjà connue dans la famille.', misses: "Tout le reste. Un résultat normal n'écarte pas une autre cause.", incidental: 'Très rare' },
			array: { name: 'ACPA', lead: "On vérifie qu'aucune page ne manque et qu'aucune n'est en double.", sees: "Les morceaux de chromosome perdus ou en trop, sur tous les chromosomes. Souvent proposée en premier en cas de trouble du neurodéveloppement, d'épilepsie associée ou de plusieurs malformations.", misses: 'Une lettre changée, les répétitions de FMR1, un échange de morceaux sans perte.', incidental: 'Possible' },
			exome: { name: 'Exome clinique', lead: "On lit les gènes, surtout ceux déjà reliés à des maladies, mais pas ce qu'il y a entre eux.", sees: "Les lettres changées dans la partie codante des gènes. C'est environ 1 % du génome, mais la plupart des variations connues des maladies rares s'y trouvent.", misses: 'Les régions entre les gènes, les répétitions comme FMR1, certains petits morceaux perdus.', incidental: 'Possible' },
			genome: { name: 'Génome', lead: 'On lit presque tout le livre : plus de 3 milliards de lettres.', sees: 'Les gènes, les régions entre les gènes et beaucoup de morceaux perdus ou en trop. En France, il est proposé dans des situations définies.', misses: 'On lit presque tout, mais on ne sait pas encore tout interpréter. Certaines zones restent difficiles à lire.', incidental: 'Possible' }
		},
		genes: {
			FMR1: ["Syndrome de l'X fragile", "On compte les répétitions du motif CGG : habituellement moins de 55. Entre 55 et 200, on parle de prémutation : elle peut s'allonger à la génération suivante et avoir ses propres effets sur la santé. Au-delà de 200, c'est la mutation complète."],
			CFTR: ['Mucoviscidose et maladies liées à CFTR', 'On cherche deux variations, une sur chaque copie du gène. Le test de la sueur complète souvent le diagnostic. Une seule variation : on est en général porteur sain.']
		},
		scale: 'Plus on lit large, plus on a de chances de trouver, mais aussi de tomber sur des résultats incertains ou inattendus.',
		more: 'Comment ça se passe ?',
		how: "Le plus souvent, une prise de sang. Pour l'exome et le génome, on demande souvent aussi celle des deux parents : comparer aide à interpréter. Les examens peuvent se suivre, ou le médecin peut commencer directement par un examen large."
	},

	transmission: {
		alt: 'Arbre : deux parents et quatre enfants', father: 'père', mother: 'mère',
		modes: {
			dominant: { name: 'Dominante', title: 'Un risque sur deux à chaque enfant', lead: "Chaque parent donne une seule de ses deux copies. L'enfant reçoit donc la copie modifiée, ou l'autre, comme à pile ou face." },
			recessive: { name: 'Récessive', title: 'Un risque sur quatre à chaque grossesse', lead: "Chaque parent a une copie modifiée et n'est pas malade. L'enfant est malade s'il reçoit les deux." },
			x: { name: "Liée à l'X", title: "Le risque dépend du sexe de l'enfant", lead: "La mère a une copie modifiée sur l'un de ses deux X. Un garçon qui la reçoit est en général malade, car il n'a qu'un X. Une fille peut avoir des signes, souvent plus légers." },
			denovo: { name: 'Nouvelle variation', title: 'Parfois, la variation est nouvelle', lead: 'Elle est apparue par hasard, sans que les parents aient fait quoi que ce soit. Le risque pour une autre grossesse est faible, mais pas nul.' }
		},
		states: { got: 'reçue', not: 'non reçue', ill: 'malade', carrierM: 'porteur sain', carrierF: 'porteuse', none: 'non porteur' },
		draw: 'Tirer une autre famille',
		count: { got: ["{n} enfant sur {t} l'a reçue", "{n} enfants sur {t} l'ont reçue"], ill: ['{n} enfant sur {t} est malade', '{n} enfants sur {t} sont malades'] },
		both: "Le père peut transmettre autant que la mère, même pour un risque de cancer du sein ou de l'ovaire.", bothRare: 'Le père peut transmettre autant que la mère.',
		fromMother: 'Variation chez la mère', fromFather: 'Variation chez le père',
		chance: "Le hasard recommence à zéro pour chaque enfant. Avoir déjà un enfant qui l'a reçue ne change rien pour le suivant.",
		notIll: "<b>La recevoir ne veut pas dire tomber malade.</b> Ne pas l'avoir reçue veut dire qu'on ne peut pas la transmettre.",
		varies: "Les signes peuvent être très différents d'une personne à l'autre, même dans une famille.",
		fragileX: "L'X fragile (FMR1) suit des règles particulières, car la répétition peut s'allonger d'une génération à l'autre."
	},

	test: {
		run: 'Lancer la lecture', again: 'Relire',
		onco: {
			title: 'Une prise de sang, plusieurs gènes lus en même temps', caption: 'Exemple de panel. La liste dépend de votre histoire.',
			lead: 'Le laboratoire lit un <b>panel</b> : les gènes dont on sait qu\'ils comptent pour votre situation.',
			steps: ['Consultation : votre histoire, votre arbre, vos questions', 'Votre accord écrit, puis la prise de sang', 'Lecture des gènes, puis interprétation', 'Résultat expliqué en consultation'],
			end: "Le délai se compte souvent en mois. Il peut être plus court si un traitement en dépend. Votre médecin vous dira ce qu'il en est."
		},
		family: {
			title: 'On cherche une seule variation, celle de la famille', caption: 'Exemple : la variation de la famille est dans BRCA2.',
			lead: "On sait déjà où regarder. La réponse est donc claire dans presque tous les cas : vous l'avez reçue, ou non.",
			steps: ['Consultation : vous décidez, en prenant votre temps', 'Prélèvement, parfois répété pour confirmer', "Lecture du passage précis de l'ADN", 'Résultat expliqué en consultation'],
			end: 'Rien ne presse. Vous pouvez en parler avec un psychologue, avant ou après.'
		}
	},

	// une carte : [titre, ce que ça veut dire, pour moi, pour ma famille]
	results: {
		me: 'Pour moi', meOrChild: 'Pour moi ou mon enfant', family: 'Pour ma famille',
		titles: { onco: 'Trois réponses possibles', family: 'Une réponse claire, et le droit de ne pas savoir', rare: 'Trois réponses possibles' },
		onco: {
			found: ['Une variation responsable est trouvée', "Elle augmente le risque de certains cancers. Ce n'est pas un diagnostic de cancer.", 'Un suivi adapté vous est proposé, et parfois des mesures de prévention ou un traitement.', 'Vos proches peuvent faire un test ciblé. Pour les enfants, en général une fois majeurs.'],
			none: ["Rien n'est trouvé", "Aucune explication dans les gènes lus. Cela n'exclut pas tout à fait une prédisposition.", 'Votre suivi dépend de votre histoire personnelle et familiale.', 'Pas de test ciblé possible. Une surveillance peut quand même leur être conseillée.'],
			unsure: ['Une variation de signification incertaine', 'On voit une différence, mais on ne sait pas encore si elle a un effet.', 'On ne change pas votre suivi pour elle seule. Son interprétation peut évoluer.', 'Elle ne sert pas à décider du suivi de vos proches. On peut parfois les étudier pour mieux la comprendre.']
		},
		familyKnown: {
			none: ["Je ne l'ai pas reçue", "La variation de la famille n'est pas présente chez vous.", 'En général, votre risque est celui de tout le monde. Vous gardez les dépistages habituels.', 'Vous ne pouvez pas la transmettre à vos enfants.'],
			found: ["Je l'ai reçue", "Votre risque de certains cancers est augmenté. Vous n'êtes pas malade pour autant.", 'Un suivi et des mesures de prévention vous sont proposés, selon le gène et votre âge.', "Chacun de vos enfants a un risque sur deux de l'avoir reçue. Le test leur est en général proposé une fois majeurs."],
			unsure: ['Je préfère ne pas savoir', 'Vous pouvez renoncer au test, ou au résultat, même après la prise de sang.', "Vous pourrez changer d'avis plus tard. Une surveillance peut être discutée en attendant.", 'Vos proches gardent leur propre liberté de choix.']
		},
		rare: {
			found: ['La cause est trouvée', 'Une variation explique probablement la maladie. On peut lui donner un nom.', "Cela peut guider le suivi, éviter d'autres examens et, parfois, ouvrir un traitement.", "On peut préciser le risque pour les frères et sœurs et pour un projet d'enfant."],
			none: ["Rien n'est trouvé", "On n'explique pas la maladie aujourd'hui. Une cause génétique reste possible.", 'Le suivi continue. Un autre examen, ou une nouvelle lecture des données plus tard, peut apporter une réponse.', 'Le risque pour une autre grossesse se discute en consultation.'],
			unsure: ['Une variation de signification incertaine', 'On voit une différence, mais on ne sait pas si elle cause la maladie.', "D'autres examens peuvent aider. Son interprétation peut évoluer avec le temps.", "Tester les parents, parfois d'autres proches, aide souvent à trancher."]
		}
	},

	// suit les modèles de l'arrêté du 26 octobre 2026 (majeur ; mineur)
	choices: {
		title: 'Je réfléchis à mes choix',
		intro: "Il n'y a pas de bonne réponse. Ces questions suivent le formulaire officiel, que vous signerez à part avec votre médecin.",
		yes: 'Oui', no: 'Non',
		who: ["Pour qui est l'examen ?", 'Pour moi', 'Pour mon enfant'],
		exam: ["Est-ce que j'accepte l'examen ?", "Est-ce que j'accepte l'examen pour mon enfant ?", 'Je veux réfléchir'],
		result: 'Est-ce que je souhaite connaître le résultat ?',
		incidental: 'Si on découvre autre chose par hasard, est-ce que je veux le savoir ?',
		incidentalMe: "C'est ce qu'on appelle un résultat incident. On ne le cherche pas, et il est sans lien avec la raison de l'examen.",
		incidentalFamily: "Avec un test ciblé, c'est très rare.",
		incidentalChild: "Pour un enfant, on ne vous le dira que s'il existe quelque chose à faire tout de suite pour lui ou pour sa famille : prévenir ou soigner.",
		whom: 'Pour qui ? (un ou deux choix)', forMe: 'Pour moi-même', forFamily: 'Pour ma famille', forChild: 'Pour mon enfant', forChildFamily: 'Pour sa famille',
		which: 'Pour quelles maladies ? (un ou deux choix)', care: 'On peut prévenir ou soigner', noCare: "On ne peut ni prévenir ni soigner aujourd'hui",
		whichExample: "Exemple du premier cas : un risque de maladie du cœur que l'on peut surveiller. Exemple du second : une maladie neurologique de l'adulte, sans traitement à ce jour.",
		tell: ['Si un résultat concerne mes proches, qui les prévient ?', 'Si un résultat concerne la famille, qui la prévient ?'], tellMe: 'Moi', tellDoctor: 'Le médecin, à ma demande',
		tellWhy: "La loi demande de les informer lorsqu'une prévention ou des soins existent. La lettre du médecin ne donne ni votre nom, ni votre maladie.",
		recap: 'À dire à mon médecin', recapEmpty: 'Vos réponses apparaîtront ici.', recapKept: "Rien n'est enregistré : tout s'efface en quittant la page.",
		said: {
			exam: ["J'accepte l'examen", "J'accepte l'examen pour mon enfant"], noExam: "Je n'accepte pas l'examen pour le moment", think: 'Je veux du temps pour réfléchir',
			result: 'Je souhaite connaître le résultat', noResult: 'Je ne souhaite pas connaître le résultat',
			incidental: 'Je souhaite être informé(e) des résultats incidents', noIncidental: 'Je ne souhaite pas être informé(e) des résultats incidents',
			me: 'pour moi', family: 'pour ma famille', child: 'pour mon enfant', childFamily: 'pour sa famille', and: ' et ',
			care: "si l'on peut prévenir ou soigner", noCare: "même si l'on ne peut ni prévenir ni soigner", childOnly: "s'il y a quelque chose à faire tout de suite",
			tellMe: 'Je préviendrai moi-même mes proches', tellDoctor: 'Je demanderai au médecin de prévenir mes proches'
		},
		changeMind: ["Je peux changer d'avis", "Jusqu'au rendu du résultat, vous pouvez retirer votre accord, en tout ou en partie, sans vous justifier."],
		words: ['Incident ou incertain ?', "<b>Incertain</b> : on voit une variation, mais on ne sait pas l'interpréter.", "<b>Incident</b> : on sait l'interpréter, mais ce n'était pas la question posée."],
		child: ['Et mon enfant ?', "On cherche aussi son accord, s'il est en âge de comprendre. Les titulaires de l'autorité parentale signent le formulaire."]
	}
};
