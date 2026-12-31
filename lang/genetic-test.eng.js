// English texts of docs/genetic-test.html ("Understanding my genetic test"), read by js/genetic-test.js.
// Same keys as lang/genetic-test.fr.js, checked by tests/patient-page/genetic_test.js. The rules on consent are the French ones.
var GENETIC_TEST_TEXT = window.GENETIC_TEST_TEXT || {};
GENETIC_TEST_TEXT.en = {
	title: 'Understanding my genetic test',
	draft: '',
	scope: 'This page gives explanations about genetic analyses in general. It replaces neither the consultation nor the consent form. None of your answers is saved or sent.',
	sources: 'Sources (in French)',
	bar: {
		home: 'GeneTree home page', other: 'Français', change: 'Change situation', phone: 'On my phone', print: 'Print',
		consult: 'Consultation mode', read: 'Reading mode', screens: 'Screens', previous: 'Previous', start: 'Start', next: 'Next', restart: 'Back to the beginning'
	},
	phone: {
		title: 'Continue on my phone', text: 'Open the camera of the phone and point it at this square. The page opens at the beginning, with no information about you.',
		alt: 'QR code of the address written below', close: 'Close'
	},
	screens: { dna: 'DNA', cancer: 'Cancer and heredity', rare: 'Rare diseases', transmission: 'Inheritance', test: 'The analysis', results: 'The results', choices: 'My choices' },

	start: {
		lead: 'A few screens to understand what is looked for, what the result can say, and what you can choose.',
		paths: {
			onco: 'Suspected genetic predisposition to cancer',
			rare: 'Suspected rare genetic disease',
			family: 'Search for a family genetic variant'
		},
		steps: ['individual', 'blood sample', 'DNA', 'sequencing and analysis', 'result'],
		caption: 'The principle of a genetic test is to analyse a part of your DNA and to check whether a variant that may affect your health is present or absent.',
		alt: "The steps of a genetic analysis: individual, blood sample, DNA, sequencing and analysis, result"
	},

	dna: {
		// [button, title, text]
		levels: [
			['The body', 'Our body is made of cells', 'The human body is made of trillions of cells.'],
			['The cell', 'Inside every living cell, there is DNA', 'Almost every cell has a nucleus. This is where the DNA is.'],
			['DNA', 'DNA carries the genetic information', 'It is a very long thread, wound up in each chromosome, like a text that the cell can read.'],
			['The chromosome', 'DNA is condensed into chromosomes, inherited from each parent', 'We have 46 of them: 23 inherited from the mother, 23 inherited from the father.'],
			['The gene', 'The gene is the functional unit: one gene = one function', 'A gene is a segment of DNA that gives the cell an instruction. We have about 20,000 of them, most in two copies.'],
			['The letters', 'A variant is a difference in the text of DNA', 'DNA is written with four letters: A, T, G, C. In the example, only one has changed: the “G” of the reference DNA is a “T” in the person tested.']
		],
		organs: ['brain', 'lungs', 'breasts', 'heart', 'liver', 'stomach', 'kidneys', 'bowel', 'ovaries', 'prostate'],
		zoom: 'Zoom in', mother: 'from the mother', father: 'from the father', same: 'same gene', wound: 'a chromosome', unwound: 'the DNA, once unwound', gene: 'a gene', usual: 'Reference DNA', changed: 'DNA of the person tested',
		meaning: 'We all have millions of variants. The change (variant) does not necessarily cause a disease: most often, it does not. The work of the laboratory specialist is to determine whether the function of the gene is altered because of this variant. If so, it is called a pathogenic variant, or mutation.',
		examples: [['cold', 'gold', 'One letter changes, and so does the meaning.'], ['grey', 'gray', 'The word changes, the meaning stays the same.']]
	},

	cancer: {
		title: 'Most cancers are not linked to a genetic (or hereditary) predisposition',
		alt: 'Out of 100 cancers, 5 to 10 are linked to a hereditary alteration',
		caption: '<b>100 cancers.</b> Between <b class="v">5 and 10</b> are linked to a hereditary genetic alteration (estimate of the French National Cancer Institute, INCa).',
		lead: 'Most often, a cancer comes from variants that appeared during life, in a few cells only. They are not passed on to children.',
		text: ['In some families, a variant is present from birth, in every cell. It increases the risk of certain cancers. This is called a <b>predisposition</b>.'],
		more: 'What suggests a predisposition?',
		signs: ['Several cancers of the same type, or of related types, on the same side of the family', 'A cancer at a younger age than usual', 'Several cancers in the same person', 'Some particular types of cancer']
	},

	rare: {
		title: 'Four tests, from the most precise to the widest',
		caption: 'These are your chromosomes, which are the DNA in its condensed form.', spot: 'The magnifying glass shows the only place that is analysed.', wide: 'In strong blue, what the test analyses.',
		simplified: 'Simplified drawing: a single copy of each chromosome, sizes enlarged.',
		alt: 'The chromosomes, with the part analysed by the test in colour', missing: 'missing piece', letter: 'one letter changed',
		sees: 'It sees', misses: 'It sees poorly', incidental: 'Incidental finding',
		exams: {
			target: { name: 'Targeted test', lead: 'A single sentence is read again, where the answer is expected.', sees: 'One precise gene, chosen from the signs or from a variant already identified in the family.', misses: 'Everything else. A normal result does not rule out another cause.', incidental: 'Very rare' },
			array: { name: 'Microarray', lead: 'We check that no page is missing and that none is there twice.', sees: 'Pieces of chromosome lost or in excess, on every chromosome. Often offered first for a neurodevelopmental disorder, an associated epilepsy or several malformations.', misses: 'One letter changed, the FMR1 repeats, an exchange of pieces without loss.', incidental: 'Possible' },
			exome: { name: 'Clinical exome', lead: 'The genes are read, above all those already linked to diseases, but not what lies between them.', sees: 'Letters changed in the coding part of the genes. This is about 1% of the genome, but most of the known variants of rare diseases are there.', misses: 'The regions between genes, repeats such as FMR1, some small lost pieces.', incidental: 'Possible' },
			genome: { name: 'Genome', lead: 'Almost the whole book is read: more than 3 billion letters.', sees: 'The genes, the regions between genes and many pieces lost or in excess. In France, it is offered in defined situations.', misses: 'Most of the DNA is sequenced, but the analysis is complex and never final. Some regions remain hard to read.', incidental: 'Possible' }
		},
		genes: {
			FMR1: ['Fragile X syndrome', 'The repeats of the CGG motif are counted: usually fewer than 55. Between 55 and 200, it is called a premutation: it can get longer in the next generation and have effects of its own on health. Above 200, it is the full mutation.'],
			CFTR: ['Cystic fibrosis and CFTR-related diseases', 'We look for two variants, one on each copy of the gene. The sweat test often completes the diagnosis. With a single variant, a person is usually a healthy carrier.']
		},
		scale: 'The wider we read, the more likely we are to find the answer, but also to come across uncertain or unexpected results.',
		more: 'How does it work in practice?',
		how: 'Most often, a blood sample. For the exome and the genome, samples from both parents are often requested too: comparing helps to interpret. The tests may follow one another, or the doctor may start directly with a wide one.'
	},

	transmission: {
		alt: 'Pedigree: two parents and four children', father: 'father', mother: 'mother',
		modes: {
			dominant: { name: 'Dominant', title: 'A one in two risk for each child', lead: 'Each parent gives only one of their two copies of each chromosome, and so of each gene. The child inherits the changed copy, or the other one, like tossing a coin.' },
			recessive: { name: 'Recessive', title: 'A one in four risk at each pregnancy', lead: 'Each parent has one changed copy and is not ill. The child is ill if both are inherited.' },
			x: { name: 'X-linked', title: 'The risk depends on the sex of the child', lead: 'The mother has a changed copy on one of her two X chromosomes. A boy who inherits it is usually ill, because he has only one X. A girl may have signs, often milder.' },
			denovo: { name: 'New variant', title: 'Sometimes, the variant is new', lead: 'It appeared by chance, through nothing the parents did. The risk for another pregnancy is low, but not zero.' }
		},
		states: { got: 'inherited', not: 'not inherited', ill: 'ill', carrierM: 'carrier', carrierF: 'carrier', none: 'not a carrier' },
		marks: {
			dominant: '<b>Vertical line</b>: the variant is present. It does not always cause illness.',
			recessive: '<b>Half hatched</b>: a single changed copy. The person is a carrier, usually without being ill.',
			x: '<b>Half hatched</b>: a changed copy on one of the two X chromosomes.'
		},
		draw: 'New family', children: 'Children:', childrenLabel: 'Number of children', inThis: 'In this family:',
		one: { got: ['the child did not inherit it', 'the child inherited it'], ill: ['the child is not ill', 'the child is ill'] },
		count: { got: ['{n} child out of {t} inherited it', '{n} children out of {t} inherited it'], ill: ['{n} child out of {t} is ill', '{n} children out of {t} are ill'] },
		both: 'The father can pass it on as much as the mother, even for a risk of breast or ovarian cancer.', bothRare: 'The father can pass it on as much as the mother.',
		fromMother: 'Variant present in the mother', fromFather: 'Variant present in the father',
		chance: 'Already having a child who inherited it does not change the risk of the next child.',
		varies: 'The signs can be very different from one person to another, even within a family.',
		fragileX: 'Fragile X (FMR1) follows rules of its own, because the repeat can get longer from one generation to the next.'
	},

	test: {
		indication: 'Indication:', count: '{n} genes analysed',
		onco: {
			title: 'One blood sample, several genes read at the same time', caption: 'Example, from the recommendations of the French Genetics and Cancer Group (GGC, Unicancer). The list of genes analysed depends on the analysis prescribed and on the laboratory.',
			lead: 'A specialist of the genetics laboratory analyses a gene or a set of genes (<b>panel</b>) known to matter for your situation.',
			steps: ['Consultation: your personal and family history, your pedigree, the principle of the genetic analysis and what it involves, your questions', 'Your written consent, then the blood sample', 'The genes are sequenced, then interpreted', 'The result is given and explained in a consultation'],
			end: 'It often takes months.'
		},
		family: {
			title: 'We look for a single variant, the one of the family', caption: 'Example: the variant of the family is in BRCA2.',
			lead: 'We already know where to look. So the answer is clear in almost every case: you inherited it, or you did not.',
			steps: ['Consultation: you decide, in your own time', 'Sample, sometimes repeated to confirm', 'The precise segment of DNA is read', 'The result is given and explained in a consultation'],
			end: 'There is no hurry. You can talk about it with a psychologist, before or after.'
		}
	},

	results: {
		me: 'For me', meOrChild: 'For me or my child', family: 'For my family',
		titles: { onco: 'Three possible results', family: 'A clear answer, and the right not to know', rare: 'Three possible results' },
		onco: {
			found: ['A responsible variant is identified', 'It increases the risk of certain cancers.', 'You are offered an adapted follow-up, and sometimes preventive measures or a treatment.', 'Your relatives can have a targeted test.'],
			none: ['No responsible variant is identified', 'This does not rule out a genetic predisposition.', 'Your follow-up depends on your personal and family history.', 'No targeted test is possible. Surveillance may still be advised for them.'],
			unsure: ['A variant of uncertain significance', 'We see a difference, but we do not know yet whether it has an effect.', 'Your follow-up is not changed because of it alone. Its interpretation may change.', 'It is not used to decide on the follow-up of your relatives. They can sometimes be studied to understand it better.']
		},
		familyKnown: {
			none: ['I did not inherit it', 'You do not have the variant of the family.', 'In general, your risk is the same as anyone else\'s. You keep the usual screening.', 'You cannot pass it on to your children.'],
			found: ['I inherited it', 'Your risk of certain cancers is increased. This does not mean that you are ill.', 'You are offered a follow-up and preventive measures, depending on the gene and your age.', 'Each of your children has a one in two risk of having inherited it. The test is usually offered to them once they are adults.'],
			unsure: ['I prefer not to know', 'You can decline the test, or the result, even after the blood sample.', 'You can change your mind later. Surveillance can be discussed in the meantime.', 'Your relatives keep their own freedom of choice.']
		},
		rare: {
			found: ['The cause is identified', 'A variant probably explains the disease. It can be given a name.', 'This can guide the follow-up, avoid other tests and, sometimes, open the way to a treatment.', 'The risk can be specified for brothers and sisters and for a plan to have a child.'],
			none: ['No responsible variant is identified', 'The disease is not explained today. A genetic cause remains possible.', 'The follow-up goes on. Another test, or a new reading of the data later, may bring an answer.', 'The risk for another pregnancy is discussed in a consultation.'],
			unsure: ['A variant of uncertain significance', 'We see a difference, but we do not know whether it causes the disease.', 'Other tests can help. Its interpretation may change over time.', 'Testing the parents, sometimes other relatives, often helps to decide.']
		}
	},

	choices: {
		title: 'Thinking about my choices',
		intro: 'These questions follow the official French form, which you will sign separately with your doctor.',
		yes: 'Yes', no: 'No',
		who: ['Who is the test for?', 'For me', 'For my child'],
		exam: ['Do I accept the test?', 'Do I accept the test for my child?', 'I want to think about it'],
		result: 'Do I want to know the result?',
		incidental: 'If something else is found by chance, do I want to know?',
		incidentalMe: 'This is called an incidental finding. It is not looked for, and it has no link with the reason for the test.',
		incidentalFamily: 'With a targeted test, it is very rare.',
		incidentalChild: 'For a child, you will be told only if there is something to do right away for the child or the family: prevention or care.',
		whom: 'For whom? (one or two choices)', forMe: 'For myself', forFamily: 'For my family', forChild: 'For my child', forChildFamily: "For my child's family",
		which: 'For which diseases? (one or two choices)', care: 'Prevention or care exists', noCare: 'No prevention or care exists today',
		whichExample: 'Example of the first case: a risk of heart disease that can be monitored. Example of the second: a neurological disease of adults, with no treatment to date.',
		tell: ['If a result concerns my relatives, who tells them?', 'If a result concerns the family, who tells them?'], tellMe: 'I do', tellDoctor: 'The doctor, at my request',
		tellWhy: 'French law requires that they be informed when prevention or care exists. The letter from the doctor gives neither your name nor your disease.',
		recap: 'To tell my doctor', recapEmpty: 'Your answers will appear here.', recapKept: 'Nothing is saved: everything is erased when you leave the page.',
		said: {
			exam: ['I accept the test', 'I accept the test for my child'], noExam: 'I do not accept the test for now', think: 'I want time to think',
			result: 'I want to know the result', noResult: 'I do not want to know the result',
			incidental: 'I want to be told about incidental findings', noIncidental: 'I do not want to be told about incidental findings',
			me: 'for me', family: 'for my family', child: 'for my child', childFamily: "for my child's family", and: ' and ',
			care: 'if prevention or care exists', noCare: 'even if no prevention or care exists', childOnly: 'if there is something to do right away',
			tellMe: 'I will tell my relatives myself', tellDoctor: 'I will ask the doctor to tell my relatives'
		},
		changeMind: ['I can change my mind', 'Until the result is given, you can withdraw your consent, fully or in part, without giving a reason.'],
		words: ['Incidental or uncertain?', '<b>Uncertain</b>: we see a variant, but we cannot interpret it.', '<b>Incidental</b>: we can interpret it, but it was not the question asked.'],
		child: ['And my child?', 'Their agreement is sought too, if they are old enough to understand. The holders of parental authority sign the form.']
	}
};
