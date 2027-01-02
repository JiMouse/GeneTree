// GeneTree: saving the person editor of the drawing (js/nodes.js, #person_details) into the family.
// Each change of a field saves the whole editor:
// one step of Undo.
//
//   personForm.read(person, $form)   the person (an object of the family) updated from the fields of the editor
//   personForm.save(opts)            the person of the editor (#id_name) updated in a copy of the family, drawn again
(function(personForm, $) {

	// pregnancy and adoption; consultand, index case and carriers
	var SWITCHES = ['adopted_in', 'adopted_out', 'miscarriage', 'stillbirth', 'termination', 'ectopic', 'only_child', 'consultand', 'index_case', 'carrier', 'no_disease', 'no_cancer', 'normal_workup'];

	personForm.read = function(person, $form) {
		var radio = function(group) { var r = $form.find('input[type=radio][name=' + group + ']:checked'); return r.length ? r.val() : null; };
		var status = radio('status'), sex = radio('sex'), born = String(person.yob || '');
		if(status !== null) person.status = status;		// 0 alive, 1 deceased
		if(sex !== null) person.sex = sex;

		// pregnancy and adoption: present or not
		SWITCHES.forEach(function(k) {
			var box = $form.find('#id_' + k);
			if(!box.length) return;
			if(box.is(':checked')) person[k] = true; else delete person[k];
		});

		// an ongoing pregnancy, or someone whose sex is not known
		var ongoing = $form.find('#id_ongoing');
		if(ongoing.length) { if(person.sex === 'U' || ongoing.is(':checked')) person.ongoing = ongoing.is(':checked'); else delete person.ongoing; }

		if(!person.normal_workup) { delete person.normal_workup_age; delete person.normal_workup_type; }

		// the lists: copy number, gender identity, ART role
		$form.find('select[name=copy_number], select[name=gender_identity], select[name=donor_type]').each(function() {
			if(this.value) person[this.name] = this.value; else delete person[this.name];
		});

		// the fields shown: names, dates, ages, comment and the other details; the ages at diagnosis "<disease>_diagnosis_age_0"
		$form.find('input[type=text]:visible, input[type=number]:visible, textarea:visible').not('.nm-name-part').each(function() {
			var f = $(this);
			if(!this.name || f.data('invalid')) return;		// not usable: the person's value is kept (js/nodes.js)
			var key = /_diagnosis_age_0$/.test(this.name) ? this.name.slice(0, -2) : this.name;
			var value = f.val(), before = person[key];
			if(value) person[key] = value;
			else if(f.data('noage') === 1) person[key] = '';	// a disease without age: kept
			else delete person[key];
			// the year of a diagnosis, as it was typed: kept beside its age, for the clinical history; another age has none
			if(/_diagnosis_age$/.test(key)) {
				var yearKey = key.replace(/_age$/, '_year'), typed = f.data('yearAge') === value ? f.data('year') : null;
				if(typed) person[yearKey] = typed;
				else if(before !== undefined && String(before) !== String(value)) delete person[yearKey];
			}
		});

		// the year of birth worked out from the age, an age given as "about 30" (js/main.js)
		if($form.find('#id_age:visible').length) {
			var worked = typeof yobFromAge === 'function' ? yobFromAge(person.name, person) : undefined;
			if(worked) person.yob_from_age = worked; else delete person.yob_from_age;
			if($form.find('#id_age_about').is(':checked') && person.age) person.age_approx = String(person.age); else delete person.age_approx;
		}

		// another year of birth: the ages at diagnosis whose year is known follow, in their fields too (js/main.js)
		if(String(person.yob || '') !== born && typeof diagnosisAgesAgain === 'function') {
			var again = diagnosisAgesAgain(person);
			Object.keys(again).forEach(function(k) {
				person[k] = again[k];
				$form.find('input').filter(function() { return this.name === k + '_0'; }).val(again[k]).trigger('input');
			});
		}

		// height, weight, head circumference: the BMI follows (written in the CanRisk file), and the day they were measured
		if($form.find('#id_hgt:visible').length) {
			var h = parseFloat(person.hgt)/100, w = parseFloat(person.wgt), had = $form.find('#id_wgt').data('was');
			if(h > 0 && w > 0) person.bmi = (w/(h*h)).toFixed(2);
			else if(had) delete person.bmi;		// a BMI read from a CanRisk file, without a weight, is kept
			var day = $form.find('#id_measured_on').val();
			if(day && (person.hgt || person.wgt || person.hc)) person.measured_on = day; else delete person.measured_on;
		}

		// "Nom" and "Prénom", once one of them has been changed
		var civil = $form.find('#id_civil_name');
		if(civil.data('edited') && $form.find('.nm-name-part:visible').length)
			setCivilName(person, $form.find('#id_civil_last').val(), $form.find('#id_civil_first').val());

		// the yes/no of a cancer (the other yes/no of the other details are shown, read-only)
		$form.find('input[type=checkbox]').filter(function() { return /cancer2?$/.test(this.name); }).each(function() {
			if(this.checked) person[this.name] = true; else delete person[this.name];
		});
		return person;
	};

	personForm.save = function(opts) {
		var dataset = ptree.copy_dataset(gtHistory.current(opts));
		var person = family.get(dataset, $('#id_name').val());
		if(!person) { console.warn('person not found when saving details'); return; }
		personForm.read(person, $('#person_details'));
		if(person.index_case) dataset.forEach(function(q) { if(q !== person) delete q.index_case; });		// one index case in a family
		// "cancer : sans réponse" of the patient's questionnaire, answered here
		var left = typeof answeredComment === 'function' ? answeredComment(person) : person.comment;
		if(left !== person.comment) {
			if(left) person.comment = left; else delete person.comment;
			$('#id_comment').val(left);
		}
		family.syncTwins(dataset, person);
		opts.dataset = dataset;
		ptree.rebuild(opts);
	};

}(window.personForm = window.personForm || {}, jQuery));
