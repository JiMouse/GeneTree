// Pedigree Tree Utils
(function(pedigree_util, $, undefined) {

	pedigree_util.buildTree = function(opts, person, root, partnerLinks, id) {
		if (typeof person.children === typeof undefined)
			person.children = pedigree_util.getChildren(opts.dataset, person);

		if (typeof partnerLinks === typeof undefined) {
			partnerLinks = [];
			id = 1;
		}

		var nodes = pedigree_util.flatten(root);
		//console.log('NAME='+person.name+' NO. CHILDREN='+person.children.length);
		var partners = [];
		$.each(person.children, function(i, child) {
			$.each(opts.dataset, function(j, p) {
				if (((child.name === p.mother) || (child.name === p.father)) && child.id === undefined) {
					var m = pedigree_util.getNodeByName(nodes, p.mother);
					var f = pedigree_util.getNodeByName(nodes, p.father);
					m = (m !== undefined? m : pedigree_util.getNodeByName(opts.dataset, p.mother));
					f = (f !== undefined? f : pedigree_util.getNodeByName(opts.dataset, p.father));
					if(!contains_parent(partners, m, f))
						partners.push({'mother': m, 'father': f});
				}
			});
		});
		$.merge(partnerLinks, partners);

		$.each(partners, function(i, ptr) {
			var mother = ptr.mother;
			var father = ptr.father;
			mother.children = [];
			var parent = {
					name : ptree.makeid(4),
					hidden : true,
					parent : null,
					father : father,
					mother : mother,
					children : pedigree_util.getChildren(opts.dataset, mother, father)
			};

			var midx = pedigree_util.getIdxByName(opts.dataset, mother.name);
			var fidx = pedigree_util.getIdxByName(opts.dataset, father.name);
			if(!('id' in father) && !('id' in mother))
				id = setChildrenId(person.children, id);

			// look at grandparents index
			var gp = pedigree_util.get_grandparents_idx(opts.dataset, midx, fidx);
			if(gp.fidx < gp.midx) {
				father.id = id++;
				parent.id = id++;
				mother.id = id++;
			} else {
				mother.id = id++;
				parent.id = id++;
				father.id = id++;
			}
			id = updateParent(mother, parent, id, nodes, opts);
			id = updateParent(father, parent, id, nodes, opts);
			person.children.push(parent);
		});
		id = setChildrenId(person.children, id);

		$.each(person.children, function(i, p) {
			id = pedigree_util.buildTree(opts, p, root, partnerLinks, id)[1];
		});
		return [partnerLinks, id];
	};

	// update parent node and sort twins
	function updateParent(p, parent, id, nodes, opts) {
		// add to parent node
		if('parent_node' in p)
			p.parent_node.push(parent);
		else
			p.parent_node = [parent];

		// check twins lie next to each other
		if(p.mztwin || p.dztwins) {
			var twins = pedigree_util.getTwins(opts.dataset, p);
			for(var i=0; i<twins.length; i++) {
				var twin = pedigree_util.getNodeByName(nodes, twins[i].name);
				if(twin)
					twin.id = id++;
			}
		}
		return id;
	}

	function setChildrenId(children, id) {
		// sort twins to lie next to each other
		children.sort(function(a, b) {
			if(a.mztwin && b.mztwin && a.mztwin == b.mztwin)
				return 0;
			else if(a.dztwin && b.dztwin && a.dztwin == b.dztwin)
				return 0;
			else if(a.mztwin || b.mztwin || a.dztwin || b.dztwin)
				return 1;
			return 0;
		});

		$.each(children, function(i, p) {
			if(p.id === undefined) p.id = id++;
		});
		return id;
	}

	pedigree_util.isProband = function(obj) {
		return typeof $(obj).attr('proband') !== typeof undefined && $(obj).attr('proband') !== false;
	};

	pedigree_util.setProband = function(dataset, name, is_proband) {
		$.each(dataset, function(i, p) {
			if (name === p.name)
				p.proband = is_proband;
			else
				delete p.proband;
		});
	};

	pedigree_util.getProbandIndex = function(dataset) {
		var proband;
		$.each(dataset, function(i, val) {
			if (pedigree_util.isProband(val)) {
				proband = i;
				return proband;
			}
		});
		return proband;
	};

	pedigree_util.getChildren = function(dataset, mother, father) {
		var children = [];
		var names = [];
		if(mother.sex === 'F')
			$.each(dataset, function(i, p) {
				if(mother.name === p.mother)
					if(!father || father.name == p.father) {
						if($.inArray(p.name, names) === -1){
							children.push(p);
							names.push(p.name);
						}
					}
			});
		return children;
	};

	function contains_parent(arr, m, f) {
		for(var i=0; i<arr.length; i++)
			if(arr[i].mother === m && arr[i].father === f)
				return true;
		return false;
	}

	// get the siblings of a given individual - sex is an optional parameter
	// for only returning brothers or sisters
	pedigree_util.getSiblings = function(dataset, person, sex) {
		if(person === undefined || !person.mother || person.noparents)
			return [];

		return $.map(dataset, function(p, i){
			return  p.name !== person.name && !('noparents' in p) && p.mother &&
			       (p.mother === person.mother && p.father === person.father) &&
			       (!sex || p.sex == sex) ? p : null;
		});
	};

	// get the siblings + adopted siblings
	pedigree_util.getAllSiblings = function(dataset, person, sex) {
		return $.map(dataset, function(p, i){
			return  p.name !== person.name && !('noparents' in p) && p.mother &&
			       (p.mother === person.mother && p.father === person.father) &&
			       (!sex || p.sex == sex) ? p : null;
		});
	};

	// get the mono/di-zygotic twin(s)
	pedigree_util.getTwins = function(dataset, person) {
		var sibs = pedigree_util.getSiblings(dataset, person);
		var twin_type = (person.mztwin ? "mztwin" : "dztwin");
		return $.map(sibs, function(p, i){
			return p.name !== person.name && p[twin_type] == person[twin_type] ? p : null;
		});
	};

	// get the adopted siblings of a given individual
	pedigree_util.getAdoptedSiblings = function(dataset, person) {
		return $.map(dataset, function(p, i){
			return  p.name !== person.name && 'noparents' in p &&
			       (p.mother === person.mother && p.father === person.father) ? p : null;
		});
	};

	pedigree_util.getAllChildren = function(dataset, person, sex) {
		return $.map(dataset, function(p, i){
			return !('noparents' in p) &&
			       (p.mother === person.name || p.father === person.name) &&
			       (!sex || p.sex === sex) ? p : null;
		});
	};

	// get the depth of the given person from the root
	pedigree_util.getDepth = function(dataset, name) {
		var idx = pedigree_util.getIdxByName(dataset, name);
		var depth = 1;

		while(idx >= 0 && ('mother' in dataset[idx] || dataset[idx].top_level)){
			idx = pedigree_util.getIdxByName(dataset, dataset[idx].mother);
			depth++;
		}
		return depth;
	};

	// given an array of people get an index for a given person
	pedigree_util.getIdxByName = function(arr, name) {
		var idx = -1;
		$.each(arr, function(i, p) {
			if (name === p.name) {
				idx = i;
				return idx;
			}
		});
		return idx;
	};

	// get the nodes at a given depth sorted by their x position
	pedigree_util.getNodesAtDepth = function(fnodes, depth, exclude_names) {
		return $.map(fnodes, function(p, i){
			return p.depth == depth && !p.data.hidden && $.inArray(p.data.name, exclude_names) == -1 ? p : null;
		}).sort(function (a,b) {return a.x - b.x;});
	};

	// convert the partner names into corresponding tree nodes
	pedigree_util.linkNodes = function(flattenNodes, partners) {
		var links = [];
		for(var i=0; i< partners.length; i++)
			links.push({'mother': pedigree_util.getNodeByName(flattenNodes, partners[i].mother.name),
						'father': pedigree_util.getNodeByName(flattenNodes, partners[i].father.name)});
		return links;
	};

	// get ancestors of a node
	pedigree_util.ancestors = function(dataset, node) {
		var ancestors = [];
		function recurse(node) {
			if(node.data) node = node.data;
			if('mother' in node && 'father' in node && !('noparents' in node)){
				recurse(pedigree_util.getNodeByName(dataset, node.mother));
				recurse(pedigree_util.getNodeByName(dataset, node.father));
			}
			ancestors.push(node);
		}
		recurse(node);
		return ancestors;
	}

	// test if two nodes are consanguinous partners
	pedigree_util.consanguity = function(node1, node2, opts) {
		if(node1.depth !== node2.depth) // parents at different depths
			return true;
		var ancestors1 = pedigree_util.ancestors(opts.dataset, node1);
		var ancestors2 = pedigree_util.ancestors(opts.dataset, node2);
		var names1 = $.map(ancestors1, function(ancestor, i){return ancestor.name;});
		var names2 = $.map(ancestors2, function(ancestor, i){return ancestor.name;});
  		var consanguity = false;
  		$.each(names1, function( index, name ) {
  			if($.inArray(name, names2) !== -1){
  				consanguity = true;
  				return false;
  			}
  		});
  		return consanguity;
	}

	// return a flattened representation of the tree
	pedigree_util.flatten = function(root) {
		var flat = [];
		function recurse(node) {
			if(node.children)
				node.children.forEach(recurse);
			flat.push(node);
		}
		recurse(root);
		return flat;
	};

	// Adjust D3 layout positioning.
	// Position hidden parent node centring them between father and mother nodes. Remove kinks
	// from links - e.g. where there is a single child plus a hidden child
	pedigree_util.adjust_coords  = function(opts, root, flattenNodes) {
		function recurse(node) {
			if (node.children) {
				node.children.forEach(recurse);

				if(node.data.father !== undefined) { 	// hidden nodes
					var father = pedigree_util.getNodeByName(flattenNodes, node.data.father.name);
					var mother = pedigree_util.getNodeByName(flattenNodes, node.data.mother.name);
					var xmid = (father.x + mother.x) /2;
					if(!pedigree_util.overlap(opts, root.descendants(), xmid, node.depth, [node.data.name])) {
						node.x = xmid;   // centralise parent nodes
						var diff = node.x - xmid;
						if(node.children.length == 2 && (node.children[0].data.hidden || node.children[1].data.hidden)) {
							if(!(node.children[0].data.hidden && node.children[1].data.hidden)) {
								var child1 = (node.children[0].data.hidden ? node.children[1] : node.children[0]);
								var child2 = (node.children[0].data.hidden ? node.children[0] : node.children[1]);
								if( ((child1.x < child2.x && xmid < child2.x) || (child1.x > child2.x && xmid > child2.x)) &&
								    !pedigree_util.overlap(opts, root.descendants(), xmid, child1.depth, [child1.data.name])){
									child1.x = xmid;
								}
							}
						} else if(node.children.length == 1 && !node.children[0].data.hidden) {
							if(!pedigree_util.overlap(opts, root.descendants(), xmid, node.children[0].depth, [node.children[0].data.name]))
								node.children[0].x = xmid;
						} else {
							if(diff !== 0 && !nodesOverlap(opts, node, diff, root)){
								if(node.children.length == 1) {
									node.children[0].x = xmid;
								} else {
									var descendants = node.descendants();
									if(opts.DEBUG)
										console.log('ADJUSTING '+node.data.name+' NO. DESCENDANTS '+descendants.length+' diff='+diff);
									for(var i=0; i<descendants.length; i++) {
										if(node.data.name !== descendants[i].data.name)
											descendants[i].x -= diff;
									}
								}
							}
						}
					} else if((node.x < father.x && node.x < mother.x) || (node.x > father.x && node.x > mother.x)){
							node.x = xmid;   // centralise parent nodes if it doesn't lie between mother and father
					}
				}
			}
		}
		recurse(root);
		recurse(root);
	};

	// test if moving siblings by diff overlaps with other nodes
	function nodesOverlap(opts, node, diff, root) {
		var descendants = node.descendants();
		var descendantsNames = $.map(descendants, function(descendant, i){return descendant.data.name;});
		var nodes = root.descendants();
		for(var i=0; i<descendants.length; i++){
			var descendant = descendants[i];
			if(node.data.name !== descendant.data.name){
				var xnew = descendant.x - diff;
				if(pedigree_util.overlap(opts, nodes, xnew, descendant.depth, descendantsNames))
					return true;
			}
		}
		return false;
	}

	// test if x position overlaps a node at the same depth
	pedigree_util.overlap = function(opts, nodes, xnew, depth, exclude_names) {
		for(var n=0; n<nodes.length; n++) {
			if(depth == nodes[n].depth && $.inArray(nodes[n].data.name, exclude_names) == -1){
				if(Math.abs(xnew - nodes[n].x) < (opts.symbol_size*1.15))
					return true;
			}
		}
		return false;
	};

	// given a persons name return the corresponding d3 tree node
	pedigree_util.getNodeByName = function(nodes, name) {
		for (var i = 0; i < nodes.length; i++) {
			if(nodes[i].data && name === nodes[i].data.name)
				return nodes[i];
			else if (name === nodes[i].name)
				return nodes[i];
		}
	};

	// given the name of a url param get the value
	pedigree_util.urlParam = function(name){
	    var results = new RegExp('[\?&]' + name + '=([^&#]*)').exec(window.location.href);
	    if (results===null)
	       return null;
	    else
	       return results[1] || 0;
	};

	// get grandparents index
	pedigree_util.get_grandparents_idx = function(dataset, midx, fidx) {
		var gmidx = midx;
		var gfidx = fidx;
		while(  'mother' in dataset[gmidx] && 'mother' in dataset[gfidx] &&
			  !('noparents' in dataset[gmidx]) && !('noparents' in dataset[gfidx])){
			gmidx = pedigree_util.getIdxByName(dataset, dataset[gmidx].mother);
			gfidx = pedigree_util.getIdxByName(dataset, dataset[gfidx].mother);
		}
		return {'midx': gmidx, 'fidx': gfidx};
	};

	// Set or remove proband attributes.
	// If a value is not provided the attribute is removed from the proband.
	// 'key' can be a list of keys or a single key.
	pedigree_util.proband_attr = function(opts, keys, value){
		var proband = opts.dataset[ pedigree_util.getProbandIndex(opts.dataset) ];
		pedigree_util.node_attr(opts, proband.name, keys, value);
	}

	// Set or remove node attributes.
	// If a value is not provided the attribute is removed.
	// 'key' can be a list of keys or a single key.
	pedigree_util.node_attr = function(opts, name, keys, value){
		var newdataset = ptree.copy_dataset(pedcache.current(opts));
		var node = pedigree_util.getNodeByName(newdataset, name);
		if(!node){
			console.warn("No person defined");
			return;
		}

		if(!$.isArray(keys)) {
			keys = [keys];
		}

		if(value) {
			for(var i=0; i<keys.length; i++) {
				var k = keys[i];
				//console.log('VALUE PROVIDED', k, value, (k in node));
				if(k in node && keys.length === 1) {
					if(node[k] === value)
						return;
					try{
					   if(JSON.stringify(node[k]) === JSON.stringify(value))
						   return;
					} catch(e){}
				}
				node[k] = value;
			}
		} else {
			var found = false;
			for(var i=0; i<keys.length; i++) {
				var k = keys[i];
				//console.log('NO VALUE PROVIDED', k, (k in node));
				if(k in node) {
					delete node[k];
					found = true;
				}
			}
			if(!found)
				return;
		}
        ptree.syncTwins(newdataset, node);
		opts.dataset = newdataset;
		ptree.rebuild(opts);
	}

	// add a child to the proband; giveb sex, age, yob and breastfeeding months (optional)
	pedigree_util.proband_add_child = function(opts, sex, age, yob, breastfeeding){
		var newdataset = ptree.copy_dataset(pedcache.current(opts));
		var proband = newdataset[ pedigree_util.getProbandIndex(newdataset) ];
		if(!proband){
			console.warn("No proband defined");
			return;
		}
		var newchild = ptree.addchild(newdataset, proband, sex, 1)[0];
	    newchild.age = age;
	    newchild.yob = yob;
	    if(breastfeeding !== undefined)
	    	newchild.breastfeeding = breastfeeding;
		opts.dataset = newdataset;
		ptree.rebuild(opts);
		return newchild.name;
	}

	// delete node using the name
	pedigree_util.delete_node_by_name = function(opts, name){
		function onDone(opts, dataset) {
			// assign new dataset and rebuild pedigree
			opts.dataset = dataset;
			ptree.rebuild(opts);
		}
		var newdataset = ptree.copy_dataset(pedcache.current(opts));
		var node = pedigree_util.getNodeByName(pedcache.current(opts), name);
		if(!node){
			console.warn("No node defined");
			return;
		}
		ptree.delete_node_dataset(newdataset, node, opts, onDone);
	}

	// check by name if the individual exists
	pedigree_util.exists = function(opts, name){
		return pedigree_util.getNodeByName(pedcache.current(opts), name) !== undefined;
	}

	// print options and dataset
	pedigree_util.print_opts = function(opts){
    	$("#pedigree_data").remove();
    	$("body").append("<div id='pedigree_data'></div>" );
    	var key;
    	for(var i=0; i<opts.dataset.length; i++) {
    		var person = "<div class='row'><strong class='col-md-1 text-right'>"+opts.dataset[i].name+"</strong><div class='col-md-11'>";
    		for(key in opts.dataset[i]) {
    			if(key === 'name') continue;
    			if(key === 'parent')
    				person += "<span>"+key + ":" + opts.dataset[i][key].name+"; </span>";
    			else if (key === 'children') {
    				if (opts.dataset[i][key][0] !== undefined)
    					person += "<span>"+key + ":" + opts.dataset[i][key][0].name+"; </span>";
    			} else
    				person += "<span>"+key + ":" + opts.dataset[i][key]+"; </span>";
    		}
    		$("#pedigree_data").append(person + "</div></div>");

    	}
    	$("#pedigree_data").append("<br /><br />");
    	for(key in opts) {
    		if(key === 'dataset') continue;
    		$("#pedigree_data").append("<span>"+key + ":" + opts[key]+"; </span>");
    	}
	};
}(window.pedigree_util = window.pedigree_util || {}, jQuery));


// Pedigree Tree Builder
(function(ptree, $, undefined) {
	ptree.roots = {};
	ptree.legends = {};		// legend of each drawing, for the print (see print_legend)
	ptree.disease_keys = {};	// colours of the diseases of each drawing, for the print
	ptree.build = function(options) {
		if(options && options.a4 && !options.measure_only)
			ptree.a4_apply(options);	// spacing chosen for an A4 page, again when the family changed
        var opts = $.extend({ // defaults
        	targetDiv: 'pedigree_edit',
        	dataset: [ {"name": "m21", "display_name": "father", "sex": "M", "top_level": true},
        		       {"name": "f21", "display_name": "mother", "sex": "F", "top_level": true},
        			   {"name": "ch1", "display_name": "me", "sex": "F", "mother": "f21", "father": "m21", "proband": true}],
        	width: 600,
        	height: 400,
			symbol_size: 35,
			store_type: 'session',
        	zoomIn: 3,
        	zoomOut: 0.3,
        	diseases: [	{'type': 'breast_cancer', 'colour': '#F68F35'},
        				{'type': 'breast_cancer2', 'colour': 'pink'},
						{'type': 'ovarian_cancer', 'colour': '#4DAA4D'},
						{'type': 'pancreatic_cancer', 'colour': '#4289BA'},
						{'type': 'prostate_cancer', 'colour': '#D5494A'}],
			labels: ['stillbirth', 'age', 'yob', 'alleles'],
			keep_proband_on_reset: false,
			font_size: '.75em',
			// Compact layout (A4): the spacing no longer depends on the size of the screen
			layout: 'layered',    // 'layered' (js/layout.js: generations, fewest crossings, Bennett order) or 'tree' (d3.tree, as before)
			compact: false,       // true: fixed spacing between symbols, set by hgap and vgap
			hgap: 1.0,            // horizontal spacing, in symbol widths (between siblings ~1.2*hgap)
			vgap: 3.0,            // vertical spacing between generations, in symbol heights
			family_gap: 2.2,      // spacing between two sibships (cousins), in hgap units (siblings: 1.2)
			couple_gap: 1.2,      // spacing between a partner and the couple's line, in hgap units
			a4: false,            // "Format A4": compact layout whose spacing is chosen to fill an A4 page
			measure_only: false,  // internal: a drawing built off screen to be measured (no buttons, no zoom)
			name_mode: 'name',    // 'name', 'number' (Bennett: II-3, generations in roman numerals) or 'none'
			name_below: false,    // names centred under the symbol (Bennett), wrapped, not beside it
			name_wrap: 10,        // characters per line for the names under the symbols
			comment_wrap: 26,     // characters per line for the comment under the symbols
			comment_lines: 3,     // at most so many lines of comment, the last one ending with "…"
			hide_default_names: false, // hide the names GeneTree gave ("Oncle pat2", "Fils-Frère4"...)
			print_legend: false,  // legend at the foot of the printed page: people with a disease or a comment
			show_comments: true,  // comments written under the symbols (false: hidden, or in the legend)
			font_family: 'Helvetica',
			font_weight: 700,
			background: '#FFF', //"#EEE", 
			node_background: '#fdfdfd',
			validate: true,
        	DEBUG: false}, options );

        if ( $( "#fullscreen" ).length === 0 && !opts.measure_only) {
        	// add undo, redo, fullscreen buttons and event listeners once
			pbuttons.add(opts); //add undo, redo, fullscreen buttons 
			io.add(opts); //event listeners
        }

        if(!opts.measure_only) {
	        if(pedcache.nstore(opts) == -1)
	        	pedcache.add(opts);
	        pbuttons.updateButtons(opts);
        }

        // validate pedigree data
        ptree.validate_pedigree(opts);
        // group top level nodes by partners
        opts.dataset = group_top_level(opts.dataset);

        if(opts.DEBUG)
        	pedigree_util.print_opts(opts);
        var svg_dimensions = get_svg_dimensions(opts);
        var svg = d3.select("#"+opts.targetDiv)
					 .append("svg:svg")
					 .attr("width", svg_dimensions.width)
					 .attr("height", svg_dimensions.height);

		svg.append("rect")
			.attr("width", "100%")
			.attr("height", "100%")
			.attr("rx", 6)
			.attr("ry", 6)
			.style("stroke", "darkgrey")
       		.style("fill", opts.background) // or none
       		.style("stroke-width", 1);

		var xytransform = pedcache.getposition(opts);  // cached position
		var xtransform = xytransform[0];
		var ytransform = xytransform[1];
		var zoom = 1;
		if(xytransform.length == 3){
			zoom = xytransform[2];
		}

		if(xtransform === null || ytransform === null) {
			xtransform = opts.symbol_size/2;
			ytransform = (-opts.symbol_size*2.5);
		}
		var ped = svg.append("g")
				 .attr("class", "diagram")
	             .attr("transform", "translate("+xtransform+"," + ytransform + ") scale("+zoom+")");

		var layered = (opts.layout !== 'tree' && typeof pedigree_layout !== 'undefined');
		var root = null;
		if(!layered) {	// the former layout of pedigreejs (opts.layout 'tree'): its tree under a hidden root
			var top_level = $.map(opts.dataset, function(val, i){return 'top_level' in val && val.top_level ? val : null;});
			var hidden_root = {
				name : 'hidden_root',
				id : 0,
				hidden : true,
				children : top_level
			};
			pedigree_util.buildTree(opts, hidden_root, hidden_root);
			root = d3.hierarchy(hidden_root);
		}
		ptree.roots[opts.targetDiv] = root;

		/// get score at each depth used to adjust node separation
		var tree_dimensions = ptree.get_tree_dimensions(opts);
		if(opts.DEBUG)
			console.log('opts.width='+svg_dimensions.width+' width='+tree_dimensions.width+
					    ' opts.height='+svg_dimensions.height+' height='+tree_dimensions.height);

		// check the number of visible nodes equals the size of the pedigree dataset
		var vis_nodes = $.map(opts.dataset, function(p, i){return p.hidden ? null : p;});
		if(vis_nodes.length != opts.dataset.length) {
			throw create_err('NUMBER OF VISIBLE NODES DIFFERENT TO NUMBER IN THE DATASET');
		}

		var nodes, flattenNodes;
		if(layered) {
			// the places of the people: js/layout.js alone (shared with GenoTree). No tree: one node per person
			// and one hidden node per couple with children (where the line to them leaves), as pedigreejs drew them
			flattenNodes = flat_nodes(opts.dataset);
			nodes = {descendants: function() { return flattenNodes; }};
			ptree.layered_coords(opts, flattenNodes, tree_dimensions);
			// the hidden nodes the engine does not place (the root, the parents given to a partner): over their first
			// child placed, or at the origin; they are not drawn
			flattenNodes.slice().reverse().forEach(function(d) {
				if(d.x !== undefined && d.y !== undefined) return;
				var c = (d.children || []).filter(function(k) { return k.x !== undefined; })[0];
				d.x = c ? c.x : 0;
				d.y = c ? c.y - opts.symbol_size*opts.vgap : 0;
			});
		} else {	// the former layout of pedigreejs (opts.layout 'tree')
			var treemap = d3.tree().separation(function(a, b) {
				var couple = Math.max(opts.couple_gap, 0.85/opts.hgap);
				if(a.data.hidden || b.data.hidden)		// a partner and the couple's (hidden) node
					// compact: partners at least 1.7 symbols apart, so that the line between them is seen
					return (opts.compact ? couple : 1.2);
				return a.parent === b.parent ? 1.2 : (opts.compact ? opts.family_gap : 2.2);
			});
			if(opts.compact)	// fixed spacing: the drawing is as wide as the family needs, not as the screen
				treemap.nodeSize([opts.symbol_size*opts.hgap, opts.symbol_size*opts.vgap]);
			else
				treemap.size([tree_dimensions.width, tree_dimensions.height]);

			nodes = treemap(root.sort(function(a, b) { return a.data.id - b.data.id; }));
			flattenNodes = nodes.descendants();
			if(opts.compact) {	// nodeSize centres the root on 0: move the family back to the right of 0
				var minx = d3.min(flattenNodes, function(d) { return d.x; });
				flattenNodes.forEach(function(d) { d.x += -minx + opts.symbol_size; });
			}

			pedigree_util.adjust_coords(opts, nodes, flattenNodes);

		}

		// (the lines of couples go over the symbols between the partners: js/relationship-geometry.js)

		var node = ped.selectAll(".node")
					  .data(nodes.descendants())
					  .enter()
					   	.append("g")
					   	.attr("transform", function(d, i) {
							return "translate(" + d.x + "," + d.y + ")";
						});

		// provide a border to the node
		node.append("path")
			.filter(function (d) {return !d.data.hidden;})
			.attr("shape-rendering", "geometricPrecision")
			.attr("transform", function(d) {return d.data.sex == "U" && !(d.data.miscarriage || d.data.termination) ? "rotate(45)" : "";})
			.attr("d", d3.symbol().size(function(d) { return (opts.symbol_size * opts.symbol_size) + 2;})
					.type(function(d) {
						if(d.data.miscarriage || d.data.termination)
							return d3.symbolTriangle;
						return d.data.sex == "F" ? d3.symbolCircle : d3.symbolSquare;}))
			.style("stroke", function (d) {
				return d.data.age && d.data.yob && !d.data.exclude ? "#303030" : "grey";
			})
			.style("stroke-width", function (d) {
				return d.data.age && d.data.yob && !d.data.exclude ? ".3em" : ".1em";
			})
			.style("stroke-dasharray", function (d) {return !d.data.exclude ? null : ("3, 3");})
			.style("fill", "none");

		// set a clippath
		node.append("clipPath")
			.attr("id", function (d) {return d.data.name;}).append("path")
			.filter(function (d) {return !(d.data.hidden && !opts.DEBUG);})
			.attr("class", "node")
			.attr("transform", function(d) {return d.data.sex == "U" && !(d.data.miscarriage || d.data.termination) ? "rotate(45)" : "";})
			.attr("d", d3.symbol().size(function(d) {
					if (d.data.hidden)
						return opts.symbol_size * opts.symbol_size / 5;
					return opts.symbol_size * opts.symbol_size;
				})
				.type(function(d) {
					if(d.data.miscarriage || d.data.termination)
						return d3.symbolTriangle;
					return d.data.sex == "F" ? d3.symbolCircle :d3.symbolSquare;}));

		// pie plots for disease colours
		var pienode = node.selectAll("pienode")
		   .data(function(d) {     		// set the disease data for the pie plot
			   var ncancers = 0;
			   var cancers = $.map(opts.diseases, function(val, i){
				   if(prefixInObj(opts.diseases[i].type, d.data)) {ncancers++; return 1;} else return 0;
			   });
			   if(ncancers === 0) cancers = [1];
			   return [$.map(cancers, function(val, i){
				   return {'cancer': val, 'ncancers': ncancers, 'id': d.data.name,
					   	   'sex': d.data.sex, 'proband': d.data.proband, 'hidden': d.data.hidden,
					   	   'affected': d.data.affected,
					   	   'exclude': d.data.exclude};})];
		   })
		   .enter()
		    .append("g");

		pienode.selectAll("path")
		    .data(d3.pie().value(function(d) {return d.cancer;}))
		    .enter().append("path")
		    	.attr("clip-path", function(d) {return "url(#"+d.data.id+")";}) // clip the rectangle
			    .attr("class", "pienode")
			    .attr("d", d3.arc().innerRadius(0).outerRadius(opts.symbol_size))
			    .style("fill", function(d, i) {
			    	if(d.data.exclude)
			    		return 'lightgrey';
			    	if(d.data.ncancers === 0) {
			    		if(d.data.affected)
			    			return 'darkgrey';
				    	return opts.node_background;
			    	}
					//if patterns
					if(patterns().includes(opts.diseases[i].colour)){
						return patternsId()[patterns().indexOf(opts.diseases[i].colour)]
					}
			    	return opts.diseases[i].colour;
			    });

		// adopted in/out brackets
		node.append("path")
			.filter(function (d) {return !d.data.hidden && (d.data.adopted_in || d.data.adopted_out);})
			.attr("d", function(d) { {
				function get_bracket(dx, dy, indent) {
					return 	"M" + (dx+indent) + "," + dy +
							"L" + dx + " " + dy +
							"L" + dx + " " + (dy+(opts.symbol_size *  1.28)) +
							"L" + dx + " " + (dy+(opts.symbol_size *  1.28)) +
							"L" + (dx+indent) + "," + (dy+(opts.symbol_size *  1.28))
				}
				var dx = -(opts.symbol_size * 0.66);
				var dy = -(opts.symbol_size * 0.64);
				var indent = opts.symbol_size/4;
				return get_bracket(dx, dy, indent)+get_bracket(-dx, dy, -indent);
				}})
			.style("stroke", function (d) {
				return d.data.age && d.data.yob && !d.data.exclude ? "#303030" : "grey";
			})
			.style("stroke-width", function (d) {
				return ".1em";
			})
			.style("stroke-dasharray", function (d) {return !d.data.exclude ? null : ("3, 3");})
			.style("fill", "none");


		// alive status = 0; dead status = 1
		var status = node.append('line')
		.filter(function (d) {return d.data.status == 1;})
		    .style("stroke", "black")
		    .attr("x1", function(d, i) {return -0.6*opts.symbol_size;})
		    .attr("y1", function(d, i) {return 0.6*opts.symbol_size;})
		    .attr("x2", function(d, i) {return 0.6*opts.symbol_size;})
		    .attr("y2", function(d, i) {return -0.6*opts.symbol_size;});

		// The labels chosen for the print (name_mode: names, numbers or none) are those of the A4 page and
		// of its preview; with screen_names, the usual screen drawing (not compact) keeps the names.
		var name_mode = (opts.screen_names && !opts.compact ? 'name' : (opts.name_mode || 'name'));
		// numbers and legend: the diseases are written in the legend, not under the symbols
		var diseases_in_legend = (name_mode === 'number' && opts.print_legend && opts.legend_diseases !== false);
		// names of individuals
		var name_text = function(d) {
			if(opts.DEBUG)
				return ('display_name' in d.data ? d.data.display_name : d.data.name) + '  ' + d.data.id;
			if(name_mode === 'none') return '';
			if(name_mode === 'number') return bennett_numbers[d.data.name] || '';
			var n = 'display_name' in d.data ? d.data.display_name : '';
			if(opts.hide_default_names && typeof isDefaultName === 'function' && isDefaultName(n, {IndivID: d.data.name}))
				return '';
			return n;
		};
		// Bennett numbering: generation in roman numerals, individuals numbered left to right
		var bennett_numbers = {};
		if(name_mode === 'number') {
			var roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
			var bygen = {};
			flattenNodes.forEach(function(d) { if(!d.data.hidden && !d.data.no_children) (bygen[d.depth] = bygen[d.depth] || []).push(d); });
			Object.keys(bygen).sort(function(a, b){ return a-b; }).forEach(function(depth, g) {
				bygen[depth].sort(function(a, b){ return a.x - b.x; }).forEach(function(d, i) {
					bennett_numbers[d.data.name] = (roman[g+1] || (g+1)) + '-' + (i+1);
				});
			});
		}
		// Comments on the drawing: shown unless the user hid them (button "Commentaires").
		var show_comments = (opts.show_comments !== false);
		// Legend at the foot of the printed page: only the people with a disease or a comment (shown on the
		// drawing or hidden), so that it stays short. Each one by the label of the drawing (number
		// or name), with the name when the label is a number, and the comment when it is hidden
		// from the drawing. A comment shown on the drawing is never taken off it by the legend.
		var legend = [];
		var disease_text = function(d) {	// "ca. sein: 40, ca. ovaire: 49", as under the symbols
			var out = [];
			for(var j=0; j<opts.diseases.length; j++) {
				var t = opts.diseases[j].type;
				if(t+'_diagnosis_age' in d.data) out.push(t.replace('_', ' ').replace('cancer', 'ca.') + ': ' + d.data[t+'_diagnosis_age']);
			}
			return out.join(', ');
		};
		if(opts.print_legend && name_mode !== 'none') {
			flattenNodes.filter(function(d) { return !d.data.hidden && !d.data.no_children; })
				.sort(function(a, b) { return a.depth - b.depth || a.x - b.x; })
				.forEach(function(d) {
					var key = (name_mode === 'number' ? bennett_numbers[d.data.name] : name_text(d));
					if(!key) return;
					// the term of a stillbirth alone ("26") is written on the drawing: not a comment
					var note = comment_on_drawing(d.data);
					if(!disease_text(d) && !note) return;
					var name = '';
					if(name_mode === 'number') {
						name = 'display_name' in d.data ? String(d.data.display_name || '') : '';
						if(opts.hide_default_names && typeof isDefaultName === 'function' && isDefaultName(name, {IndivID: d.data.name}))
							name = '';
					}
					var comment = (show_comments ? '' : note);
					var diseases = (diseases_in_legend ? disease_text(d) : '');
					if(name || comment || diseases) legend.push({key: key, name: name, diseases: diseases, comment: comment});
				});
		}
		ptree.legends[opts.targetDiv] = legend;
		// key of the colours of the diseases present in the family (for the print)
		ptree.disease_keys[opts.targetDiv] = opts.diseases.filter(function(dis) {
			return opts.dataset.some(function(p) { return (dis.type+'_diagnosis_age') in p; });
		}).map(function(dis) { return {label: dis.type.replace('_', ' ').replace('cancer', 'ca.'), colour: dis.colour}; });

		var name_lines = {};	// lines of each name under its symbol (name_below)
		var name_lh = parseFloat(getPx(opts.font_size))*1.1 + 1;	// height of a line of text under a symbol
		if(opts.name_below) {
			node.filter(function (d) { return !d.data.hidden || opts.DEBUG; }).each(function(d) {
				var lines = wrap_name(name_text(d), opts.name_wrap);
				name_lines[d.data.name] = lines.length;
				var t = d3.select(this).append("text")
					.attr("class", "ped_label ped_name")
					.attr("text-anchor", "middle")
					.attr("font-family", opts.font_family)
					.attr("font-size", opts.font_size)
					.attr("font-weight", opts.font_weight);
				lines.forEach(function(l, i) {
					t.append("tspan").attr("x", 0).attr("y", opts.symbol_size*0.5 + (i+1)*name_lh).text(l);
				});
			});
		} else {
			addLabel(opts, node, ".25em", -(0.4 * opts.symbol_size), -(0.1 * opts.symbol_size), name_text, 'ped_name');
		}

/*		var warn = node.filter(function (d) {
    		return (!d.data.age || !d.data.yob) && !d.data.hidden;
		}).append("text")
		.attr('font-family', 'FontAwesome')
		.attr("x", ".25em")
		.attr("y", -(0.4 * opts.symbol_size), -(0.2 * opts.symbol_size))
		.html("\uf071");
		warn.append("svg:title").text("incomplete");*/

		var font_size = parseInt(getPx(opts.font_size)) + 4;
		// display label defined in opts.labels e.g. alleles/genotype data
		for(var ilab=0; ilab<opts.labels.length; ilab++) {
			var label = opts.labels[ilab];
			if(label === 'comment') continue;	// last line, below the diseases
			addLabel(opts, node, ".25em", (opts.name_below ? 0 : -(0.7 * opts.symbol_size)),
				function(d) {
					if(!d.data[label] || (label === 'yob' && d.data.dbirth)) // not return year if full year is specified
						return;
					if(label === 'civil_name' && d.data.civil_name === d.data.display_name) return; // already shown as the name
					var first = (opts.name_below ? opts.symbol_size*0.5 + ((name_lines[d.data.name]||0)+1)*name_lh : font_size*2.25);
					d.y_offset = (ilab === 0 || !d.y_offset ? first : d.y_offset+font_size);
					return d.y_offset;
				},
				function(d) {
					if(d.data[label]) {
						if(label === 'alleles') {
							var alleles = "";
							var vars = d.data.alleles.split(';');
							for(var ivar = 0;ivar < vars.length;ivar++) {
								if(vars[ivar] !== "") alleles += vars[ivar] + ';';
							}
							return alleles;
						} else if(label === 'age') {
							return d.data[label] +' ans'; // switch 'y' to ' ans'
						} else if(label === 'stillbirth') {
							// Bennett: "SB 26 wk"; in French "MFIU 26 SA" (the term is written in the comment)
							var L = (typeof lang !== 'undefined' && lang) || {}, term = stillbirthTerm(d.data);
							return (L.stillbirth_label || 'SB') + (term ? ' ' + term + ' ' + (L.stillbirth_term || 'wk') : '');
						} else if(label === 'yob' && d.data.dbirth) { // not return year if full year is specified
							return
						} else if(label === 'civil_name' && d.data.civil_name === d.data.display_name) { // already shown as the name
							return
						}
						return d.data[label];
					}
				}, 'indi_details');
		}

		// individuals disease details
		for(var i=0;i<opts.diseases.length; i++) {
			var disease = opts.diseases[i].type;
			addLabel(opts, node, ".25em", (opts.name_below ? 0 : -(0.7 * opts.symbol_size)),
					function(d) {
						var y_offset = (d.y_offset ? d.y_offset+font_size:
							(opts.name_below ? opts.symbol_size*0.5 + ((name_lines[d.data.name]||0)+1)*name_lh : font_size*2.2));
						for(var j=0;j<opts.diseases.length; j++) {
							if(disease === opts.diseases[j].type)
								break;
							if(prefixInObj(opts.diseases[j].type, d.data))
								y_offset += font_size-1;
						}
						return y_offset;
					},
					function(d) {
						if(diseases_in_legend) return '';	// in the legend of the page
						var dis = disease.replace('_', ' ').replace('cancer', 'ca.');
						return disease+'_diagnosis_age' in d.data ? dis +": "+ d.data[disease+'_diagnosis_age'] : '';
					}, 'indi_details');
		}

		// the comment: always the last lines, below the name, the age, the date of birth and the diseases; cut into
		// lines (comment_wrap characters, at most comment_lines), its HPO signs counted ("+ 11 signes HPO")
		if(show_comments && opts.labels.indexOf('comment') >= 0) {
			node.filter(function (d) { return (!d.data.hidden || opts.DEBUG) && comment_on_drawing(d.data); }).each(function(d) {
				var parts = comment_parts(d.data), nmax = opts.comment_lines || 3;
				var y = (d.y_offset ? d.y_offset+font_size :
					(opts.name_below ? opts.symbol_size*0.5 + ((name_lines[d.data.name]||0)+1)*name_lh : font_size*2.2));
				if(!diseases_in_legend) opts.diseases.forEach(function(dis) {
					if(prefixInObj(dis.type, d.data)) y += font_size-1;
				});
				// the count of the HPO signs on a last line of its own, never cut
				var lines = (parts.text ? comment_lines(parts.text, opts.comment_wrap, parts.hpo ? Math.max(nmax-1, 1) : nmax) : []);
				if(parts.hpo) lines.push(parts.hpo);
				var t = d3.select(this).append("text")
					.attr("text-anchor", (opts.name_below ? "middle" : null))
					.attr("class", "indi_details ped_label ped_comment")
					.attr("font-family", opts.font_family)
					.attr("font-size", opts.font_size)
					.attr("font-weight", opts.font_weight);
				lines.forEach(function(l, i) {
					t.append("tspan").attr("x", (opts.name_below ? 0 : -(0.7 * opts.symbol_size))).attr("y", y + i*(font_size-1)).text(l);
				});
			});
		}

		// editing buttons around each person (none on a preview, e.g. the patient page)
		if(!opts.preview) widgets.addWidgets(opts, node);
		// "SansEnfant" (a couple with no children): no symbol, no label, no button; only the link drawn below
		node.filter(function (d) { return d.data.no_children; }).selectAll('*').remove();
		draw_ghosts(opts, ped, node);

		// lines between people (couples, lines to the children, twins, "no children"): the geometry shared with
		// GenoTree (js/relationship-geometry.js), from the positions of the people drawn. One path per couple and one
		// per child, bound to the nodes as pedigreejs bound them ({mother, father}, {source, target}).
		draw_lines(opts, ped, flattenNodes);
		if(opts.edit && !opts.preview && !opts.measure_only && opts.layout !== 'tree' && typeof pedigree_layout !== 'undefined')
			add_move(opts, ped, node, flattenNodes);
		// "Réorganiser": shown while someone has been moved
		$('#' + (opts.btn_target || 'pedigree_history') + ' .fa-th').toggle(ptree.hasPositions(opts.dataset));

		// draw proband arrow
		var probandIdx  = pedigree_util.getProbandIndex(opts.dataset);
		if(typeof probandIdx !== 'undefined') {
			var probandNode = pedigree_util.getNodeByName(flattenNodes, opts.dataset[probandIdx].name);

			ped.append("svg:defs").append("svg:marker")    // arrow head
			    .attr("id", "triangle")
			    .attr("refX", 6)
			    .attr("refY", 6)
			    .attr("markerWidth", 20)
			    .attr("markerHeight", 20)
			    .attr("orient", "auto")
			    .append("path")
			    .attr("d", "M 0 0 12 6 0 12 3 6")
			    .style("fill", "black");

			ped.append("line")
		        .attr("x1", probandNode.x-opts.symbol_size)
		        .attr("y1", probandNode.y+opts.symbol_size)
		        .attr("x2", probandNode.x-opts.symbol_size/2)
		        .attr("y2", probandNode.y+opts.symbol_size/2)
		        .attr("stroke-width", 1)
		        .attr("stroke", "black")
		        .attr("marker-end", "url(#triangle)");
		}

		// drag and zoom
		if(!opts.measure_only) {
			pzoom.init_zoom(opts,svg);
			if(typeof ptree.onbuilt === 'function') ptree.onbuilt(opts);
		}

		return opts;
	};

	// validate pedigree data
	ptree.validate_pedigree = function(opts){
		if(opts.validate) {
			if (typeof opts.validate == 'function') {
				if(opts.DEBUG)
					console.log('CALLING CONFIGURED VALIDATION FUNCTION');
				return opts.validate.call(this, opts);;
		    }

			function create_err(err) {
				console.error(err);
				return new Error(err);
			}

			// check consistency of parents sex
			var uniquenames = [];
			var famids = [];
			for(var p=0; p<opts.dataset.length; p++) {
				if(!p.hidden) {
					if(opts.dataset[p].mother || opts.dataset[p].father) {
						var display_name = opts.dataset[p].display_name;
						if(!display_name)
							display_name = 'unnamed';
						display_name += ' (IndivID: '+opts.dataset[p].name+')';
						var mother = opts.dataset[p].mother;
						var father = opts.dataset[p].father;
						if(!mother || !father) {
							throw create_err('Missing parent for '+display_name);
						}

						var midx = pedigree_util.getIdxByName(opts.dataset, mother);
						var fidx = pedigree_util.getIdxByName(opts.dataset, father);
						if(midx === -1)
							throw create_err('The mother (IndivID: '+mother+') of family member '+
									         display_name+' is missing from the pedigree.');
						if(fidx === -1)
							throw create_err('The father (IndivID: '+father+') of family member '+
									         display_name+' is missing from the pedigree.');
						if(opts.dataset[midx].sex !== "F")
							throw create_err("The mother of family member "+display_name+
									" is not specified as female. All mothers in the pedigree must have sex specified as 'F'.");
						if(opts.dataset[fidx].sex !== "M")
							throw create_err("The father of family member "+display_name+
									" is not specified as male. All fathers in the pedigree must have sex specified as 'M'.");
					}
				}
				if(!opts.dataset[p].name)
					throw create_err(display_name+' has no IndivID.');
				if($.inArray(opts.dataset[p].name, uniquenames) > -1)
					throw create_err('IndivID for family member '+display_name+' is not unique.');
				uniquenames.push(opts.dataset[p].name);

				if($.inArray(opts.dataset[p].famid, famids) === -1 && opts.dataset[p].famid) {
					famids.push(opts.dataset[p].famid);
				}
			}

			if(famids.length > 1) {
				throw create_err('More than one family found: '+famids.join(", ")+'.');
			}
			// warn if there is a break in the pedigree
			var unconnected = ptree.unconnected(opts.dataset);
			if(unconnected.length > 0)
				console.warn("individuals unconnected to pedigree ", unconnected);
		}
	}

	// check if the object contains a key with a given prefix
	function prefixInObj(prefix, obj) {
		var found = false;
		if(obj)
			$.each(obj, function(k, n){
			    if(k.indexOf(prefix+"_") === 0 || k === prefix) {
			    	found = true;
			    	return found;
			    }
			});
		return found;
	}

	// return a list of individuals that aren't connected to the target
	ptree.unconnected = function(dataset){
		var target = dataset[ pedigree_util.getProbandIndex(dataset) ];
		if(!target){
			console.warn("No target defined");
			if(dataset.length == 0) {
				throw "empty pedigree data set";
			}
			target = dataset[0];
		}
        var connected = [target.name];
        var change = true;
        var ii = 0;
        while(change && ii < 200) {
        	ii++;
        	var nconnect = connected.length;
            $.each(dataset, function( idx, p ) {
            	if($.inArray( p.name, connected ) != -1) {
            		// check if this person or a partner has a parent
            		var ptrs = get_partners(dataset, p);
            		var has_parent = (p.name === target.name || !p.noparents);
            		for(var i=0; i<ptrs.length; i++){
            			if(!pedigree_util.getNodeByName(dataset, ptrs[i]).noparents)
            				has_parent = true;
            		}

            		if(has_parent){
	            		if(p.mother && $.inArray( p.mother, connected ) == -1)
	            			connected.push(p.mother);
	            		if(p.father && $.inArray( p.father, connected ) == -1)
	            			connected.push(p.father);
            		}
            	} else if( !p.noparents &&
            			  ((p.mother && $.inArray( p.mother, connected ) != -1) ||
            			   (p.father && $.inArray( p.father, connected ) != -1))){
            		connected.push(p.name);
            	}
        		// include any children
            	include_children(connected, p, dataset);
            });
            change = (nconnect != connected.length);
        }
        var names = $.map(dataset, function(val, i){return val.name;});
        return $.map(names, function(name, i){return $.inArray(name, connected) == -1 ? name : null;});
	};

	function include_children(connected, p, dataset) {
		if($.inArray( p.name, connected ) == -1)
			return;
		combineArrays(connected, get_partners(dataset, p));
		var children = pedigree_util.getAllChildren(dataset, p);
    	$.each(children, function( child_idx, child ) {
    		if($.inArray( child.name, connected ) == -1) {
    			connected.push(child.name);
    			combineArrays(connected, get_partners(dataset, child));
    		}
    	});
	}

	// combine arrays ignoring duplicates
	function combineArrays(arr1, arr2) {
	    for(var i=0; i<arr2.length; i++)
	    	if($.inArray( arr2[i], arr1 ) == -1) arr1.push(arr2[i]);
	}

	// Positions from the layered layout (js/layout.js) in place of d3.tree(): generations, order of each
	// generation chosen to avoid crossings (Bennett: twins side by side, the eldest on the left, the man on
	// the left), each family under its parents. The d3 hierarchy is kept (links, buttons); only x, y and
	// depth change. depth becomes the generation (1 = the top one); the depth in the tree is kept in tree_depth.
	ptree.layered_coords = function(opts, flattenNodes, dims) {
		var couple = (opts.compact ? Math.max(opts.couple_gap, 0.85/opts.hgap) : 1.2);
		var L = pedigree_layout.compute(opts.dataset, {partner: 2*couple, sibling: 1.2, family: (opts.compact ? opts.family_gap : 2.2)});
		ptree.layouts[opts.targetDiv] = L;
		var unit, offset, vy;
		if(opts.compact) {
			unit = opts.symbol_size*opts.hgap;
			offset = opts.symbol_size;
			vy = function(g) { return (g+1)*opts.symbol_size*opts.vgap; };
		} else {	// the screen: as wide as the drawing area allows, within readable limits
			unit = Math.min(Math.max(dims.width/Math.max(L.span, 1), opts.symbol_size), opts.symbol_size*3);
			offset = Math.max((dims.width - L.span*unit)/2, opts.symbol_size);	// the symbol furthest left not cut
			vy = function(g) { return (g+1)/L.ngen*dims.height; };
		}
		var byName = {};
		flattenNodes.forEach(function(d) {
			d.tree_depth = d.depth;
			if(!d.data.hidden && L.x[d.data.name] !== undefined) {
				d.x = offset + L.x[d.data.name]*unit;
				d.y = vy(L.gen[d.data.name]);
				d.depth = L.gen[d.data.name]+1;
				byName[d.data.name] = d;
			}
		});
		flattenNodes.forEach(function(d) {	// a couple's hidden node: between the partners
			if(d.data.hidden && d.data.father && d.data.mother) {
				var f = byName[d.data.father.name], m = byName[d.data.mother.name];
				var drop = L.drop[d.data.father.name + '|' + d.data.mother.name];
				if(f && m) {
					d.x = (drop !== undefined ? offset + drop*unit : (f.x + m.x)/2); d.y = f.y; d.depth = f.depth;
					d.drop_t = (Math.abs(m.x - f.x) > 0.01 ? (d.x - f.x) / (m.x - f.x) : 0.5);	// where the line to the children leaves, between the partners
				}
			}
		});
		// people moved by hand (Position "dx,dy", in symbol sizes, as GenoTree's offsets): from their place in the
		// layout; the line to a couple's children keeps its place between the partners
		var S = opts.symbol_size, moved = false;
		Object.keys(byName).forEach(function(n) {
			var o = ptree.position(byName[n].data);
			if(!o) return;
			byName[n].x += o.dx*S;
			byName[n].y += o.dy*S;
			moved = true;
		});
		if(moved) flattenNodes.forEach(function(d) {
			if(!(d.data.hidden && d.data.father && d.data.mother)) return;
			var f = byName[d.data.father.name], m = byName[d.data.mother.name];
			if(f && m) { d.x = f.x + (m.x - f.x)*d.drop_t; d.y = (f.y + m.y)/2; }
		});
		// people drawn twice (Bennett): the copy's place, in its sibship
		var ghosts = {};
		Object.keys(L.ghosts || {}).forEach(function(name) {
			var g = L.ghosts[name];
			if(byName[name] && g && g.x !== undefined) ghosts[name] = {x: offset + g.x*unit, y: vy(g.gen)};
		});
		ptree.ghosts[opts.targetDiv] = ghosts;
		ptree.sibship_levels(flattenNodes, ghosts);
	};
	ptree.ghosts = {};

	// A person moved by hand: Position "dx,dy" (in symbol sizes, from his/her place in the layout), as in the table
	// and the file; GenoTree reads it as its offsets (_positions). null when not moved.
	ptree.position = function(p) {
		var m = p && typeof p.Position === 'string' && p.Position.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
		if(!m) return null;
		var dx = parseFloat(m[1]), dy = parseFloat(m[2]);
		return (dx || dy) ? {dx: dx, dy: dy} : null;
	};
	ptree.setPosition = function(p, dx, dy) {
		var r = function(v) { return Math.round(v*100)/100; };
		dx = r(dx); dy = r(dy);
		if(Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) delete p.Position;
		else p.Position = dx + ',' + dy;
	};
	ptree.hasPositions = function(dataset) { return (dataset || []).some(function(p) { return !!ptree.position(p); }); };

	// Moving people on the drawing (GeneTree's layout only): a person dragged, with the people selected with him/her
	// (Ctrl+click), the lines following; at the end, their Position, one step of Undo. A click without moving stays
	// a click (floating menu).
	function add_move(opts, ped, node, flattenNodes) {
		var S = opts.symbol_size, start = null;
		var couples = flattenNodes.filter(function(d) { return d.data.hidden && d.data.father && d.data.mother; });
		var byName = {};
		flattenNodes.forEach(function(d) { if(!d.data.hidden) byName[d.data.name] = d; });
		var gOf = function(name) { return node.filter(function(d) { return !d.data.hidden && d.data.name === name; }); };
		var redrawLines = function() {
			couples.forEach(function(c) {
				var f = byName[c.data.father.name], m = byName[c.data.mother.name];
				if(f && m && c.drop_t !== undefined) { c.x = f.x + (m.x - f.x)*c.drop_t; c.y = (f.y + m.y)/2; }
			});
			ped.selectAll('path.partner, path.link').remove();
			draw_lines(opts, ped, flattenNodes);
		};
		node.filter(function(d) { return !d.data.hidden && !d.data.no_children; }).call(d3.drag()
			.filter(function() { return !d3.event.button && !d3.event.ctrlKey && !d3.event.metaKey && !(typeof NodeMenu !== 'undefined' && NodeMenu.isLinking && NodeMenu.isLinking()); })
			.clickDistance(4)
			.on('start', function(d) {
				var sel = ptree.selected_names ? ptree.selected_names(opts) : [];
				var names = (sel.indexOf(d.data.name) >= 0 ? sel : [d.data.name]).filter(function(n) { return byName[n]; });
				start = {names: names, from: names.map(function(n) { return {x: byName[n].x, y: byName[n].y}; }), dx: 0, dy: 0};
			})
			.on('drag', function() {
				if(!start) return;
				start.dx += d3.event.dx; start.dy += d3.event.dy;
				if(!start.moving && Math.hypot(start.dx, start.dy) < 4) return;
				if(!start.moving) { start.moving = true; if(typeof NodeMenu !== 'undefined' && NodeMenu.close) NodeMenu.close(); }
				start.names.forEach(function(n, i) {
					var d = byName[n];
					d.x = start.from[i].x + start.dx; d.y = start.from[i].y + start.dy;
					gOf(n).attr('transform', 'translate(' + d.x + ',' + d.y + ')');
				});
				redrawLines();
			})
			.on('end', function() {
				var s = start;
				start = null;
				if(!s || !s.moving) return;
				// as the other edits of the drawing: on a copy of the family as it is in the history
				var dataset = ptree.copy_dataset(pedcache.current(opts));
				s.names.forEach(function(n) {
					var p = pedigree_util.getNodeByName(dataset, n), o = ptree.position(p) || {dx: 0, dy: 0};
					if(p) ptree.setPosition(p, o.dx + s.dx/S, o.dy + s.dy/S);
				});
				opts.dataset = dataset;
				ptree.rebuild(opts);
				$(document).trigger('fhChange', [opts]);
			}));
	}
	// where the line from the parents ends: the copy of someone drawn twice, otherwise the person
	function link_target(opts, d) {
		var g = (ptree.ghosts[opts.targetDiv] || {})[d.target.data.name];
		return g ? {x: g.x, y: g.y} : {x: d.target.x, y: d.target.y};
	}

	// Two families whose lines to their children would overlap on the same height: the family whose
	// vertical line comes down over the other's children is drawn higher (bar_level), so that the lines
	// never lie on each other and cross only where they must.
	ptree.sibship_levels = function(flattenNodes, ghosts) {
		ghosts = ghosts || {};
		var bars = [];
		flattenNodes.forEach(function(d) {
			if(!(d.data.hidden && d.data.father && d.children)) return;
			d.bar_level = 0;
			var kids = d.children.filter(function(c) { return !c.data.hidden && c.data.noparents === undefined; });
			if(!kids.length) return;
			var xs = kids.map(function(c) { return ghosts[c.data.name] ? ghosts[c.data.name].x : c.x; });
			bars.push({d: d, y: kids[0].y, lo: Math.min.apply(null, xs), hi: Math.max.apply(null, xs), x: d.x});
		});
		var above = bars.map(function() { return []; });	// above[i]: bars that bar i must be drawn above
		for(var i=0; i<bars.length; i++) for(var j=i+1; j<bars.length; j++) {
			var a = bars[i], b = bars[j];
			if(Math.abs(a.y - b.y) > 1) continue;
			var alo = Math.min(a.lo, a.x), ahi = Math.max(a.hi, a.x), blo = Math.min(b.lo, b.x), bhi = Math.max(b.hi, b.x);
			if(Math.min(ahi, bhi) - Math.max(alo, blo) <= 1) continue;
			var aOverB = a.x > b.lo - 1 && a.x < b.hi + 1, bOverA = b.x > a.lo - 1 && b.x < a.hi + 1;
			if(aOverB && !bOverA) above[i].push(j);
			else if(bOverA && !aOverB) above[j].push(i);
			else (a.x < b.x ? above[i] : above[j]).push(a.x < b.x ? j : i);
		}
		var level = {}, seen = {};
		function lvl(i) {
			if(level[i] !== undefined) return level[i];
			if(seen[i]) return 0;		// a cycle: keep it simple
			seen[i] = true;
			var l = 0;
			above[i].forEach(function(j) { l = Math.max(l, lvl(j) + 1); });
			return (level[i] = l);
		}
		bars.forEach(function(b, i) { b.d.bar_level = lvl(i); });
		// highest level on each generation: that line at the usual height, the others below it
		var top = {};
		bars.forEach(function(b) { var k = Math.round(b.y); top[k] = Math.max(top[k] || 0, b.d.bar_level); });
		bars.forEach(function(b) { b.d.bar_max = top[Math.round(b.y)]; });
	};
	// The nodes of the drawing without pedigreejs's tree: {data: the person, x, y, depth} for each person, and for each
	// couple with children {data: {name, hidden: true, father, mother}} (the parents given by pedigreejs to a partner,
	// noparents, are not a couple of the family)
	function flat_nodes(dataset) {
		var byName = {}, out = [], seen = {};
		dataset.forEach(function(p) { byName[p.name] = p; out.push({data: p, x: undefined, y: undefined, depth: undefined}); });
		dataset.forEach(function(p) {
			if(p.noparents || !p.father || !p.mother || !byName[p.father] || !byName[p.mother]) return;
			var k = p.father + '|' + p.mother;
			if(seen[k]) return;
			seen[k] = true;
			out.push({data: {name: 'couple_' + p.father + '_' + p.mother, hidden: true, father: byName[p.father], mother: byName[p.mother]},
				x: undefined, y: undefined, depth: undefined});
		});
		return out;
	}
	ptree.nodes = function(opts) {	// the nodes drawn (people and couples), as flat_nodes gives them, placed
		return $('#' + opts.targetDiv + ' .diagram > g').map(function() { return this.__data__; }).get()
			.filter(function(d) { return d && d.data && !d.data.ghost_of; });
	};

	// The lines of the drawing from js/relationship-geometry.js (one geometry for tool.html and GenoTree).
	function draw_lines(opts, ped, flattenNodes) {
		var G = (typeof pedigree_geometry !== 'undefined' ? pedigree_geometry : null);
		if(!G) { console.error('js/relationship-geometry.js not loaded: no lines drawn'); return; }
		var S = opts.symbol_size, ghosts = ptree.ghosts[opts.targetDiv] || {};
		var byName = {}, couple = {};
		flattenNodes.forEach(function(d) {
			if(!d.data || d.data.name === 'hidden_root') return;
			if(d.data.hidden && d.data.father && d.data.mother) {	// the node of a couple: where its line to the children leaves
				couple[d.data.father.name + '|' + d.data.mother.name] = d;
				return;
			}
			if(!d.data.hidden) byName[d.data.name] = d;
		});
		// the people, with where the line to the children leaves each couple (drops)
		var nodes = Object.keys(byName).map(function(n) {
			var d = byName[n], g = ghosts[n];
			return {id: n, x: d.x, y: d.y, ghost: g ? {x: g.x, y: g.y} : undefined};
		});
		var nodeOf = {};
		nodes.forEach(function(n) { nodeOf[n.id] = n; });
		Object.keys(couple).forEach(function(k) {
			var f = nodeOf[k.split('|')[0]], m = nodeOf[k.split('|')[1]], c = couple[k];
			if(!f || !m || Math.abs(m.x - f.x) < 0.01) return;
			f.drops = f.drops || {};
			f.drops[m.id] = (c.x - f.x) / (m.x - f.x);
		});
		// a partner placed with the parents of their partner (noparents) has no parents of their own
		var individuals = opts.dataset.filter(function(p) { return byName[p.name]; }).map(function(p) {
			var c = $.extend({}, p);
			if(p.noparents) { delete c.father; delete c.mother; }
			return c;
		});
		var fams = G.relationshipGeometry(nodes, {individuals: individuals}, {
			symbolSize: S,
			levelStep: S*0.35,
			// half way between the generations (lower with the names under the symbols, Format A4)
			railY: function(f) { return f.midY + (f.kidY - f.midY) * sibship_at(opts); },
			// partners related, or of two generations (as pedigreejs drew them: a double line)
			consanguineous: function(a, b) {
				if(byName[a].depth !== byName[b].depth) return true;
				return typeof family !== 'undefined' ? family.consanguineous(opts.dataset, a, b) : pedigree_util.consanguity(byName[a], byName[b], opts);
			}
		});
		var M = function(x, y) { return 'M' + x + ',' + y; }, L = function(x, y) { return 'L' + x + ',' + y; };
		var segPath = function(s) { return M(s.x1, s.y1) + L(s.x2, s.y2); };
		fams.forEach(function(f) {
			var fa = byName[f.partners[0].id], mo = byName[f.partners[1].id];
			var seg = {};
			f.segments.forEach(function(s) { seg[s.key] = s; });
			// the couple: its line (over the symbols between the partners), doubled when related, Bennett's two strokes when divorced
			var d = f.segments.filter(function(s) { return s.kind === 'partner' || s.kind === 'partner2'; }).map(segPath).join('');
			if(f.divorced) {
				var mx = (f.partners[0].x + f.partners[1].x) / 2, my = f.midY - ((f.overSpans || {}).lift || 0);
				(f.overSpans || []).forEach(function(sp) { if(mx > sp.lo && mx < sp.hi) my = sp.y; });
				d += M(mx+4, my-6) + L(mx-8, my+6) + M(mx+8, my-6) + L(mx-4, my+6);
			}
			ped.insert("path", "g").datum({mother: mo, father: fa})
				.attr("class", "partner").attr("fill", "none").attr("stroke", "#000").attr("shape-rendering", "auto").attr("d", d);
			if(!f.kids.length) return;
			var source = couple[f.partners[0].id + '|' + f.partners[1].id] || {x: f.midX, y: f.midY, data: {father: fa.data, mother: mo.data}};
			var down = (f.straight ? '' : M(f.midX, f.startY) + 'V' + f.railY);
			var twinDone = {};
			f.kids.forEach(function(k) {
				var t = byName[k.id], path, dashed = false;
				if(!t) return;
				var g = null;
				f.twinGroups.forEach(function(ks, key) { if(ks.some(function(x) { return x.id === k.id; })) g = key; });
				if(g) {
					// twins: a V from one point of the rail (Bennett), a bar between identical twins
					var obl = seg[g + '-obl-' + k.id], bar = seg[g + '-bar'];
					path = down + 'H' + obl.x1 + L(obl.x2, obl.y2) + (bar && !twinDone[g] ? segPath(bar) : '');
					twinDone[g] = true;
				} else if(f.noChild && f.noChild.id === k.id) {
					// no children: a short line from the couple, a bar as wide as a symbol
					var nc = f.noChild;
					path = M(f.midX, f.startY) + 'V' + nc.y1 + 'H' + nc.x + 'V' + nc.ybar + segPath(seg['ncbar-' + k.id]);
				} else {
					var c = seg[k.id];
					if(!c) return;
					dashed = !!c.dashed;
					path = (f.straight ? segPath(c) : down + 'H' + c.x1 + 'V' + c.y2);
				}
				ped.insert("path", "g").datum({source: source, target: t})
					.attr("class", "link").attr("fill", "none").attr("stroke", "#000").attr("stroke-width", 1)
					.attr("stroke-dasharray", dashed ? "5,5" : null)
					.attr("shape-rendering", g ? "geometricPrecision" : "auto")
					.attr("d", path);
			});
		});
	}

	// Bennett: a person drawn twice. The copy (symbol and name, no buttons) stands in the sibship, the
	// line from the parents ends on it, and a dashed line joins the two.
	function draw_ghosts(opts, ped, node) {
		var ghosts = ptree.ghosts[opts.targetDiv] || {}, s = opts.symbol_size;
		node.each(function(d) {
			var g = ghosts[d.data.name];
			if(!g) return;
			var copy = this.cloneNode(true);
			$(copy).find('.popup_selection, .indi_rect, .line_drag_selection, text.indi_details').remove();
			$(copy).find('text').filter(function() { return !$(this).hasClass('ped_label'); }).remove();
			$(copy).find('[id]').removeAttr('id');
			copy.setAttribute('transform', 'translate(' + g.x + ',' + g.y + ')');
			copy.setAttribute('class', 'ghost');
			copy.setAttribute('data-ghost-of', d.data.name);
			copy.style.pointerEvents = 'none';
			// data for the code that walks the drawing (bounds of the zoom...): a hidden node, not a person
			var datum = {x: g.x, y: g.y, depth: d.depth, data: {name: d.data.name + '_copy', hidden: true, ghost_of: d.data.name}};
			copy.__data__ = datum;
			copy.querySelectorAll('*').forEach(function(el) { el.__data__ = datum; });
			this.parentNode.appendChild(copy);
			var up = Math.min(d.y, g.y) - s*1.4;
			ped.insert("path", "g")
				.attr("class", "ghost_link")
				.attr("data-ghost-of", d.data.name)
				.attr("fill", "none")
				.attr("stroke", "#000")
				.attr("stroke-dasharray", "4,3")
				.attr("d", "M" + d.x + "," + (d.y - s/2) + "C" + d.x + "," + up + " " + g.x + "," + up + " " + g.x + "," + (g.y - s/2));
		});
	}

	// where the line of a sibship stands between the parents and the children: half way on the screen;
	// lower with the names under the symbols (Format A4), to pass under the labels of the parents with
	// generations closer together (Bennett: the sibship line nearer the children)
	function sibship_at(opts) { return opts.name_below ? 0.65 : 0.5; }
	ptree.sibship_at = sibship_at;

	// height of the line from a couple to its children: half way, raised by its bar_level
	// (bar_level: the families whose lines would overlap are drawn one under the other, the highest at
	// the usual height, so that no line goes up into the labels of the parents)
	function sibship_y(opts, source, target) {
		var mid = source.y + (target.y - source.y) * sibship_at(opts);
		if(!source.bar_max) return mid;
		var room = (target.y - opts.symbol_size/2 - 4) - mid;		// down to just above the children
		var step = Math.max(0, Math.min(opts.symbol_size*0.35, room / source.bar_max));
		return mid + (source.bar_max - (source.bar_level || 0))*step;
	}
	ptree.layouts = {};

	// check for crossing of partner lines
	function check_ptr_links(opts, ptrLinkNodes){
		for(var a=0; a<ptrLinkNodes.length; a++) {
			var clash = ptree.check_ptr_link_clashes(opts, ptrLinkNodes[a]);
			if(clash)
				console.log("CLASH :: "+ptrLinkNodes[a].mother.data.name+" "+ptrLinkNodes[a].father.data.name, clash);
		}
	}

	ptree.check_ptr_link_clashes = function(opts, anode) {
		var root = ptree.roots[opts.targetDiv];
		var flattenNodes = pedigree_util.flatten(root);
		var mother, father;
		if('name' in anode) {
			anode = pedigree_util.getNodeByName(flattenNodes, anode.name);
			if(!('mother' in anode.data))
				return null;
			mother = pedigree_util.getNodeByName(flattenNodes, anode.data.mother);
			father = pedigree_util.getNodeByName(flattenNodes, anode.data.father);
		} else {
			mother = anode.mother;
			father = anode.father;
		}

		var x1 = (mother.x < father.x ? mother.x : father.x);
		var x2 = (mother.x < father.x ? father.x : mother.x);
		var dy = mother.y;

		// identify clashes with other nodes at the same depth
  		var clash = $.map(flattenNodes, function(bnode, i){
  			return !bnode.data.hidden &&
  				    bnode.data.name !== mother.data.name &&  bnode.data.name !== father.data.name &&
  				    bnode.y == dy && bnode.x > x1 && bnode.x < x2 ? bnode.x : null;
  		});
  		return clash.length > 0 ? clash : null;
	};

	function get_svg_dimensions(opts) {
        return {'width' : (pbuttons.is_fullscreen()? window.innerWidth  : opts.width),
        	    'height': (pbuttons.is_fullscreen()? window.innerHeight : opts.height)};
	}

	ptree.get_tree_dimensions = function(opts) {
		/// get score at each depth used to adjust node separation
		var svg_dimensions = get_svg_dimensions(opts);
		var maxscore = 0;
		var generation = {};
		for(var i=0; i<opts.dataset.length; i++) {
			var depth = pedigree_util.getDepth(opts.dataset, opts.dataset[i].name);
			var children = pedigree_util.getAllChildren(opts.dataset, opts.dataset[i]);

			// score based on no. of children and if parent defined
			var score = 1 + (children.length > 0 ? 0.55+(children.length*0.25) : 0) + (opts.dataset[i].father ? 0.25 : 0);
			if(depth in generation)
				generation[depth] += score;
			else
				generation[depth] = score;

			if(generation[depth] > maxscore)
				maxscore = generation[depth];
		}

		var max_depth = Object.keys(generation).length*opts.symbol_size*3.5;
		var tree_width =  (svg_dimensions.width - opts.symbol_size > maxscore*opts.symbol_size*1.65 ?
				           svg_dimensions.width - opts.symbol_size : maxscore*opts.symbol_size*1.65);
		var tree_height = (svg_dimensions.height - opts.symbol_size > max_depth ?
		      		       svg_dimensions.height - opts.symbol_size : max_depth);
		return {'width': tree_width, 'height': tree_height};
	};

	// get the partners for a given node
	function get_partners(dataset, anode) {
		var ptrs = [];
		for(var i=0; i<dataset.length; i++) {
			var bnode = dataset[i];
			if(anode.name === bnode.mother && $.inArray(bnode.father, ptrs) == -1)
				ptrs.push(bnode.father);
			else if(anode.name === bnode.father && $.inArray(bnode.mother, ptrs) == -1)
				ptrs.push(bnode.mother);
		}
		return ptrs;
	}

	// group top_level nodes by their partners
	function group_top_level(dataset) {
		// var top_level = $.map(dataset, function(val, i){return 'top_level' in val && val.top_level ? val : null;});
		// calculate top_level nodes
		for(var i=0;i<dataset.length;i++) {
			if(pedigree_util.getDepth(dataset, dataset[i].name) == 2)
				dataset[i].top_level = true;
		}

		var top_level = [];
        var top_level_seen = [];
        for(i=0;i<dataset.length;i++) {
        	var node = dataset[i];
        	if('top_level' in node && $.inArray(node.name, top_level_seen) == -1){
        		top_level_seen.push(node.name);
        		top_level.push(node);
        		var ptrs = get_partners(dataset, node);
        		for(var j=0; j<ptrs.length; j++){
        			if($.inArray(ptrs[j], top_level_seen) == -1) {
	        			top_level_seen.push(ptrs[j]);
	        			top_level.push(pedigree_util.getNodeByName(dataset, ptrs[j]));
        			}
        		}
        	}
        }

        var newdataset = $.map(dataset, function(val, i){return 'top_level' in val && val.top_level ? null : val;});
        for (i = top_level.length; i > 0; --i)
        	newdataset.unshift(top_level[i-1]);
        return newdataset;
	}

	// get height in pixels (measured once per value: measuring forces a layout of the page,
	// which made the drawing of a large family slow)
	var pxCache = {};
	function getPx(emVal){
		if (emVal === parseInt(emVal, 10)) // test if integer
			return emVal;

		if(emVal.indexOf("px") > -1)
			return emVal.replace('px', '');
		else if(emVal.indexOf("em") === -1)
			return emVal;
		if(pxCache[emVal]) return pxCache[emVal];
		var adiv = $('<div style="display: none; font-size: '+emVal+'; margin: 0; padding:0; height: auto; line-height: 1; border:0;">&nbsp;</div>').appendTo('body');
		var hgt = adiv.height();
		adiv.remove();
		if(hgt > 0) pxCache[emVal] = hgt;
		return hgt;
	};

	// A name cut into lines of about max characters, at spaces and hyphens ("Fils2-Tante pat9"
	// -> "Fils2-", "Tante pat9"); a word longer than max stays whole.
	function wrap_name(text, max) {
		text = String(text || '').trim();
		if(!text) return [];
		if(!max || text.length <= max) return [text];
		var words = text.match(/[^\s-]+-?|\s+/g).filter(function(w){ return w.trim() !== ''; });
		var lines = [], cur = '';
		words.forEach(function(w) {
			var sep = (cur && !/-$/.test(cur) ? ' ' : '');
			if(cur && (cur + sep + w).length > max) { lines.push(cur); cur = w; }
			else cur = cur + sep + w;
		});
		if(cur) lines.push(cur);
		return lines;
	}

	// The comment as drawn under the symbol: without the term of a stillbirth said alone (it is in "MFIU 26 SA"),
	// its HPO signs ("Scoliose (HPO)", written by the free text or the Phénotype HPO window) counted, not listed:
	// "suivie + 11 signes HPO". The table keeps the whole comment.
	function comment_on_drawing(data) {
		var parts = comment_parts(data);
		return parts.text + (parts.text && parts.hpo ? ' ' : '') + parts.hpo;
	}
	// {text: the comment without its HPO signs, hpo: "+ 11 signes HPO" or ''}
	function comment_parts(data) {
		if(!data || !data.comment || stillbirthTermOnly(data)) return {text: '', hpo: ''};
		var c = String(data.comment), n = 0;
		// the signs of the record first: their names may hold a comma ("Petit nez court, triangulaire")
		var hpo = (data.phenotype && Array.isArray(data.phenotype.hpo) ? data.phenotype.hpo : []);
		hpo.forEach(function(h) {
			var names = [h.label, h.labelEn].filter(Boolean);
			for(var i=0; i<names.length; i++) {
				var said = names[i] + ' (HPO)', at = c.indexOf(said);
				if(at >= 0) { c = c.slice(0, at) + c.slice(at + said.length); n++; return; }
			}
		});
		var rest = c.split(/\s*,\s*/).filter(function(x) {
			if(!x.trim()) return false;
			if(/\(HPO\)\s*$/.test(x)) { n++; return false; }
			return true;
		}).join(', ').trim();
		var L = (typeof lang !== 'undefined' && lang) || {};
		return {text: rest, hpo: n ? '+ ' + n + ' ' + (n > 1 ? (L.hpo_signs || 'HPO signs') : (L.hpo_sign || 'HPO sign')) : ''};
	}
	ptree.comment_on_drawing = comment_on_drawing;

	// A comment cut into lines of about max characters, at most nmax lines, the last ending with "…" when cut
	function comment_lines(text, max, nmax) {
		var lines = wrap_name(text, max || 26);
		nmax = nmax || 3;
		if(lines.length > nmax) {
			lines = lines.slice(0, nmax);
			var last = lines[nmax-1];
			lines[nmax-1] = (last.length > (max || 26) - 1 ? last.slice(0, (max || 26) - 1).trim() : last) + '…';
		}
		return lines;
	}
	ptree.comment_lines = comment_lines;

	// Add label
	// The term of a stillbirth, written in its comment ("26 SA", "26 sem", "26 wk"): 26
	function stillbirthTerm(data) {
		var m = data && data.stillbirth && String(data.comment || '').match(/(\d{1,2})\s*(?:SA|sem\w*|wk|weeks?|w|GA)\b/i);
		return m ? m[1] : '';
	}
	// a comment that is only that term: not written twice
	function stillbirthTermOnly(data) {
		return !!stillbirthTerm(data) && /^\s*(?:à\s*|a\s*)?\d{1,2}\s*(?:SA|sem\w*|wk|weeks?|w|GA)\s*\.?\s*$/i.test(String(data.comment || ''));
	}

	function addLabel(opts, node, size, fx, fy, ftext, class_label) {
		node.filter(function (d) {
    		return d.data.hidden && !opts.DEBUG ? false : true;
		}).append("text")
		.attr("text-anchor", (opts.name_below && class_label ? "middle" : null))
		.attr("class", class_label + ' ped_label' || "ped_label")
		.attr("x", fx)
		.attr("y", fy)
		//.attr("dy", size)
		.attr("font-family", opts.font_family)
		.attr("font-size", opts.font_size)
		.attr("font-weight", opts.font_weight)
		.text(ftext);
    }

	// ---- Format A4 -----------------------------------------------------------------------
	// The printed page: A4 in landscape, 10 mm margins, 7 mm of header (see io.print_pedigree).
	ptree.A4 = {width: 277, height: 180};
	var PT_PER_MM = 1/0.3528;

	// Size, on the printed page, of the text of a drawing of width x height (drawing units)
	// whose font is font_px drawing units high; pad: margin added around the drawing.
	ptree.paper_text_pt = function(font_px, width, height, pad, page_height) {
		var mm = Math.min(ptree.A4.width/(width+2*pad), (page_height || ptree.A4.height)/(height+2*pad));
		return font_px * mm * PT_PER_MM;
	};

	// a copy of the people without what a drawing adds to them (links to tree nodes)
	function clean_dataset(dataset) {
		return JSON.parse(JSON.stringify(dataset, function(k, v) {
			return (k === 'parent_node' || k === 'children' || k === 'id') ? undefined : v;
		}));
	}

	// Legend at the foot of the printed page: 4 columns (3 beside the colours of the diseases). Its text is
	// as large as the page allows, 12 pt for most families, smaller for a large one (over about 30 people).
	// sizes: [text (pt), height (mm) the legend may take at that size], the last one whatever its height
	ptree.LEGEND = {columns: 4, gap_mm: 5, margin_mm: 4, sizes: [[12, 62], [11, 62], [10, 70], [9, 80], [8, Infinity]]};
	// keys: colours of the diseases, in a column on the left of the legend (one line each)
	ptree.legend_layout = function(entries, keys) {
		var L = ptree.LEGEND, nkeys = (keys ? keys.length : 0), columns = L.columns - (nkeys ? 1 : 0), layout;
		for(var i=0; i<L.sizes.length; i++) {
			var pt = L.sizes[i][0], line_mm = Math.round(pt*42.5)/100, char_mm = 0.2*pt;	// a wide average character
			var keys_mm = (nkeys ? Math.min(60, Math.max.apply(null, keys.map(function(k) { return String(k.label).length; }))*char_mm + 6) + L.gap_mm : 0);
			var chars = Math.floor(((ptree.A4.width - keys_mm - (columns-1)*L.gap_mm)/columns)/char_mm), lines = 0;
			(entries || []).forEach(function(e) {
				var len = e.key.length + 1 + e.name.length + (e.diseases ? e.diseases.length + 3 : 0) + (e.comment ? e.comment.length + 3 : 0);
				lines += Math.max(1, Math.ceil(len/chars));
			});
			var rows = Math.max(Math.ceil(lines/columns), nkeys ? nkeys + 1 : 0);
			layout = {pt: pt, line_mm: line_mm, columns: columns, mm: rows*line_mm + L.margin_mm};
			if(layout.mm <= L.sizes[i][1]) break;
		}
		return layout;
	};
	// height (mm) of the legend, 0 without legend: the drawing gets what is left
	ptree.legend_mm = function(entries, keys) {
		return (entries && entries.length ? ptree.legend_layout(entries, keys).mm : 0);
	};
	// height left to the drawing on the printed page (never less than half the page)
	ptree.drawing_mm = function(entries, keys) {
		return Math.max(ptree.A4.height/2, ptree.A4.height - ptree.legend_mm(entries, keys));
	};

	// Draw the family off screen with the given settings and measure it: size of the drawing,
	// labels overlapping each other or another person's symbol, lowest label under a symbol.
	function a4_measure(options, params) {
		var div = $('#a4_measure');
		if(!div.length)
			div = $('<div id="a4_measure" aria-hidden="true" style="position:absolute;left:-20000px;top:0;visibility:hidden;"></div>').appendTo('body');
		div.empty();
		var o = $.extend({}, options, params, {targetDiv: 'a4_measure', measure_only: true, preview: true, a4: false,
			compact: true, name_below: true, DEBUG: false, dataset: clean_dataset(options.dataset)});
		o = ptree.build(o);
		var s = o.symbol_size, texts = [], syms = [], depths = {}, parents = {};
		var MARGIN = 3;		// room left between two labels, about a space
		(options.dataset || []).forEach(function(p) { if(p.mother) parents[p.mother] = true; if(p.father) parents[p.father] = true; });
		var y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, below = 0;
		d3.select('#a4_measure').selectAll('.diagram > g').each(function(d) {
			if(!d || !d.data || d.data.hidden) return;
			depths[d.depth] = true;
			var box = {x1: d.x-s/2, x2: d.x+s/2, y1: d.y-s/2, y2: d.y+s/2, who: d.data.name, depth: d.depth};
			syms.push(box);
			d3.select(this).selectAll('text.ped_label').each(function() {
				if(!this.textContent.trim()) return;
				var bb = this.getBBox();
				if(!bb.width) return;
				texts.push({x1: d.x+bb.x-MARGIN, x2: d.x+bb.x+bb.width+MARGIN, y1: d.y+bb.y, y2: d.y+bb.y+bb.height, who: d.data.name, depth: d.depth});
				if(parents[d.data.name]) below = Math.max(below, bb.y+bb.height);	// above the line of the children
			});
		});
		texts.concat(syms).forEach(function(b) {
			var m = (b.x2-b.x1 > s ? MARGIN : 0);
			x0 = Math.min(x0, b.x1+m); x1 = Math.max(x1, b.x2-m); y0 = Math.min(y0, b.y1); y1 = Math.max(y1, b.y2);
		});
		// what is printed: the same box as the print (lines and the index case's arrow included)
		var diagram = $('#a4_measure .diagram').get(0), bb = null;
		try { bb = (typeof io !== 'undefined' && io.drawn_bounds && diagram ? io.drawn_bounds(diagram) : null); } catch(e) {}
		if(bb) { x0 = bb.x; x1 = bb.x+bb.width; y0 = bb.y; y1 = bb.y+bb.height; }
		var hit = function(a, b) { return a.x1 < b.x2-0.5 && b.x1 < a.x2-0.5 && a.y1 < b.y2-0.5 && b.y1 < a.y2-0.5; };
		// overlaps on one generation (what the horizontal spacing can fix) and in all (a tall label over
		// the generation below is fixed by the vertical spacing, from 'below')
		var overlaps = 0, same = 0;
		var count = function(a, b) { if(a.who !== b.who && hit(a, b)) { overlaps++; if(a.depth === b.depth) same++; } };
		for(var i=0; i<texts.length; i++) {
			for(var j=i+1; j<texts.length; j++) count(texts[i], texts[j]);
			for(var k=0; k<syms.length; k++) count(texts[i], syms[k]);
		}
		var legend = ptree.legends.a4_measure || [], keys = ptree.disease_keys.a4_measure || [];
		delete ptree.legends.a4_measure; delete ptree.disease_keys.a4_measure;
		div.empty();
		return {width: x1-x0, height: y1-y0, overlaps: overlaps, same_generation: same, below: below, page_height: ptree.drawing_mm(legend, keys),
				generations: Object.keys(depths).length, symbol_size: s};
	}

	ptree.a4_measure = a4_measure;

	// Settings that make the family as legible as possible on an A4 page in landscape:
	// for a few symbol sizes, the tightest horizontal spacing with no label overlapping,
	// then the generations spread over the height the page leaves free. The text size is
	// what counts; among sizes within 5 % of the best text, the largest symbols win.
	ptree.a4_fit = function(options) {
		var font = parseFloat(getPx(options.font_size)) || 10;
		var base = {vgap: 3, family_gap: 1.5, couple_gap: 0.75, name_wrap: options.name_wrap || 10};

		// one symbol size: the tightest spacing without overlap, then the height of the generations
		function fit_size(s, wrap) {
			var b = $.extend({}, base, {symbol_size: s, name_wrap: wrap});
			var lo = 0.9, hi = 3.0;
			var m = a4_measure(options, $.extend({}, b, {hgap: hi}));
			while(m.same_generation && hi < 8) { lo = hi; hi *= 1.6; m = a4_measure(options, $.extend({}, b, {hgap: hi})); }
			for(var it=0; it<5; it++) {
				var mid = (lo+hi)/2, mm = a4_measure(options, $.extend({}, b, {hgap: mid}));
				if(mm.same_generation === 0) { hi = mid; m = mm; } else lo = mid;
			}
			var hgap = Math.round(hi*100)/100;
			// room under the labels of the parents before the line of their children
			var gaps = Math.max(m.generations-1, 1), ratio = m.page_height/ptree.A4.width;
			var vmin = Math.max(2.4, (m.below+4)/(s*sibship_at($.extend({}, options, {name_below: true}))));
			var hmin = m.height + gaps*s*(vmin-3);
			var vgap = vmin, target = m.width*ratio;
			if(hmin < target) vgap = Math.min(5.5, vmin + (target-hmin)/(gaps*s));	// fill the free height
			// check on the drawing itself, and lower the generations if the page is too short
			var p = $.extend({}, b, {hgap: hgap, vgap: vgap}), f = a4_measure(options, p);
			for(var k=0; k<2 && f.height > f.width*ratio*1.01 && vgap > vmin; k++) {
				vgap = Math.max(vmin, vgap - (f.height - f.width*ratio)/(gaps*s));
				f = a4_measure(options, $.extend(p, {vgap: vgap}));
			}
			// still higher than the page allows (a narrow family): the text cannot grow, so the people are
			// spread out to fill the width of the page instead of leaving it empty on both sides
			if(f.height > f.width*ratio*1.05) {
				var wide = Math.min(hgap*3, hgap*(f.height/ratio)/f.width);
				var fw = a4_measure(options, $.extend({}, p, {hgap: wide}));
				if(fw.same_generation === 0 && fw.width*ratio <= fw.height*1.02) { hgap = Math.round(wide*100)/100; f = fw; p.hgap = hgap; }
			}
			return {symbol_size: s, hgap: hgap, vgap: Math.round(vgap*100)/100, family_gap: base.family_gap,
					couple_gap: base.couple_gap, name_wrap: wrap, overlaps: f.overlaps,
					pt: ptree.paper_text_pt(font, f.width, f.height, s/2, f.page_height)};
		}
		var better = function(a, b) { return !b || (!a.overlaps && (b.overlaps || a.pt > b.pt)); };

		// names: the width of their lines, tried at a middle symbol size
		var middle = null;
		if((options.name_mode || 'name') === 'name') {
			[6, 9, 13].forEach(function(w) { var r = fit_size(24, w); if(better(r, middle)) middle = r; });
		} else {
			middle = fit_size(24, base.name_wrap);
		}
		// symbols: the text size counts; among sizes within 5 % of the best text, the largest symbols
		var results = [fit_size(18, middle.name_wrap), middle, fit_size(30, middle.name_wrap)];
		var top = Math.max.apply(null, results.map(function(r){ return r.overlaps ? 0 : r.pt; }));
		var best = null;
		results.forEach(function(r) {
			if(!r.overlaps && r.pt >= 0.95*top && (!best || r.symbol_size > best.symbol_size)) best = r;
		});
		return best || results[0];
	};

	// what the A4 settings depend on: the people, their links and what is written under them
	function a4_signature(options) {
		var keep = ['name', 'display_name', 'mother', 'father', 'sex', 'noparents', 'mztwin', 'dztwin',
					'age', 'yob', 'stillbirth', 'comment', 'dbirth', 'civil_name', 'alleles'];
		var rows = (options.dataset || []).map(function(p) {
			var r = {};
			keep.forEach(function(k) { if(k in p) r[k] = p[k]; });
			Object.keys(p).forEach(function(k) { if(/_diagnosis_age$/.test(k)) r[k] = p[k]; });
			return r;
		});
		return JSON.stringify([rows, options.name_mode, options.hide_default_names, options.print_legend, options.legend_diseases !== false, options.show_comments !== false, options.font_size, options.labels]);
	}

	// Put the A4 settings in options, measured again only when the family has changed.
	ptree.a4_apply = function(options) {
		if(!options.dataset || !options.dataset.length) return;
		var sig = a4_signature(options);
		if(options._a4_sig !== sig || !options._a4_fit) {
			// the page can measure later, behind a loading box (ptree.a4_deferred): drawn now with
			// the previous spacing, or the usual drawing when there is none yet
			if(!options._a4_sync && typeof ptree.a4_deferred === 'function') {
				ptree.a4_deferred(options);
				if(!options._a4_fit) return;
				var p = options._a4_fit;
				$.extend(options, {compact: true, name_below: true, symbol_size: p.symbol_size, hgap: p.hgap, vgap: p.vgap,
								   family_gap: p.family_gap, couple_gap: p.couple_gap, name_wrap: p.name_wrap || 10});
				return;
			}
			try {
				options._a4_fit = ptree.a4_fit(options);
			} catch(e) {
				console.warn('Format A4', e);
				options._a4_fit = {symbol_size: options.symbol_size, hgap: 1.5, vgap: 3.2, family_gap: 1.5, couple_gap: 0.75, name_wrap: 10};
			}
			options._a4_sig = sig;
		}
		var f = options._a4_fit;
		$.extend(options, {compact: true, name_below: true, symbol_size: f.symbol_size, hgap: f.hgap, vgap: f.vgap,
						   family_gap: f.family_gap, couple_gap: f.couple_gap, name_wrap: f.name_wrap || 10});
	};

	ptree.rebuild = function(opts) {
		$("#"+opts.targetDiv).empty();
		pedcache.add(opts);
		try {
			ptree.build(opts);
		} catch(e) {
			console.error(e);
			throw e;
		}

		try {
			templates.update(opts);
		} catch(e) {
			// templates not declared
		}
	};

	ptree.copy_dataset = function(dataset) {
		if(dataset[0].id) { // sort by id
			dataset.sort(function(a,b){return (!a.id || !b.id ? 0: (a.id > b.id) ? 1 : ((b.id > a.id) ? -1 : 0));});
		}

		var disallowed = ["id", "parent_node"];
		var newdataset = [];
		for(var i=0; i<dataset.length; i++){
			var obj = {};
			for(var key in dataset[i]) {
				if(disallowed.indexOf(key) == -1)
					obj[key] = dataset[i][key];
			}
			newdataset.push(obj);
		}
		return newdataset;
	};

	// add children to a given node
	ptree.addchild = function(dataset, node, sex, nchild, twin_type) {
		if(twin_type && $.inArray(twin_type, [ "mztwin", "dztwin" ] ) === -1)
			return new Error("INVALID TWIN TYPE SET: "+twin_type);

		if (typeof nchild === typeof undefined)
			nchild = 1;
		var children = pedigree_util.getAllChildren(dataset, node);
		var ptr_name, idx;
		if (children.length === 0) {
			var partner = ptree.addsibling(dataset, node, node.sex === 'F' ? 'M': 'F', node.sex === 'F');
			partner.noparents = true;
			ptr_name = partner.name;
			idx = pedigree_util.getIdxByName(dataset, node.name)+1;
		} else {
			var c = children[0];
			ptr_name = (c.father === node.name ? c.mother : c.father);
			idx = pedigree_util.getIdxByName(dataset, c.name);
		}

		if(twin_type)
			var twin_id = getUniqueTwinID(dataset, twin_type);
		var newchildren = [];
		for (var i = 0; i < nchild; i++) {
			var child = {"name": ptree.makeid(4), "sex": sex,
					     "mother": (node.sex === 'F' ? node.name : ptr_name),
				         "father": (node.sex === 'F' ? ptr_name : node.name)};
			dataset.splice(idx, 0, child);

			if(twin_type)
				child[twin_type] = twin_id;
			newchildren.push(child);
		}
		return newchildren;
	};

	//
	ptree.addsibling = function(dataset, node, sex, add_lhs, twin_type) {
		if(twin_type && $.inArray(twin_type, [ "mztwin", "dztwin" ] ) === -1)
			return new Error("INVALID TWIN TYPE SET: "+twin_type);

		var newbie = {"name": ptree.makeid(4), "sex": sex};
		if(node.top_level) {
			newbie.top_level = true;
		} else {
			newbie.mother = node.mother;
			newbie.father = node.father;
		}
		var idx = pedigree_util.getIdxByName(dataset, node.name);

		if(twin_type) {
			setMzTwin(dataset, dataset[idx], newbie, twin_type);
		}

		if(add_lhs) { // add to LHS
			if(idx > 0) idx--;
		} else
			idx++;
		dataset.splice(idx, 0, newbie);
		return newbie;
	};

	// set two siblings as twins
	function setMzTwin(dataset, d1, d2, twin_type) {
		if(!d1[twin_type]) {
			d1[twin_type] = getUniqueTwinID(dataset, twin_type);
			if(!d1[twin_type])
				return false;
		}
		d2[twin_type] = d1[twin_type];
		if(d1.yob)
			d2.yob = d1.yob;
		if(d1.age && (d1.status == 0 || !d1.status))
			d2.age = d1.age;
		return true;
	}

	// get a new unique twins ID, max of 10 twins in a pedigree
	function getUniqueTwinID(dataset, twin_type) {
		var mz = [1, 2, 3, 4, 5, 6, 7, 8, 9, "A"];
		for(var i=0; i<dataset.length; i++) {
			if(dataset[i][twin_type]) {
				var idx = mz.indexOf(dataset[i][twin_type]);
				if (idx > -1)
					mz.splice(idx, 1);
			}
		}
		if(mz.length > 0)
			return mz[0];
		return undefined;
	}

	// sync attributes of twins
	ptree.syncTwins = function(dataset, d1) {
		if(!d1.mztwin && !d1.dztwin)
			return;
		var twin_type = (d1.mztwin ? "mztwin" : "dztwin");
		for(var i=0; i<dataset.length; i++) {
			var d2 = dataset[i];
			if(d2[twin_type] && d1[twin_type] == d2[twin_type] && d2.name !== d1.name) {
				if(twin_type === "mztwin")
				  d2.sex = d1.sex;
				if(d1.yob)
					d2.yob = d1.yob;
				if(d1.age && (d1.status == 0 || !d1.status))
					d2.age = d1.age;
			}
		}
	};

	// check integrity twin settings
	function checkTwins(dataset) {
		var twin_types = ["mztwin", "dztwin"];
		for(var i=0; i<dataset.length; i++) {
			for(var j=0; j<twin_types.length; j++) {
				var twin_type = twin_types[j];
				if(dataset[i][twin_type]) {
					var count = 0;
					for(var j=0; j<dataset.length; j++) {
						if(dataset[j][twin_type] == dataset[i][twin_type])
							count++;
					}
					if(count < 2)
						delete dataset[i][[twin_type]];
				}
			}
		}
	}

	// add parents to the 'node'
	ptree.addparents = function(opts, dataset, name) {
		var mother, father;
		var root = ptree.roots[opts.targetDiv];
		var flat_tree = pedigree_util.flatten(root);
		var tree_node = pedigree_util.getNodeByName(flat_tree, name);
		var node  = tree_node.data;
		var depth = (tree_node.tree_depth !== undefined ? tree_node.tree_depth : tree_node.depth);   // depth in the tree (1 = a top_level node)

		var pid = -101;
		var ptr_name;
		var children = pedigree_util.getAllChildren(dataset, node);
		if(children.length > 0){
			ptr_name = children[0].mother == node.name ? children[0].father : children[0].mother;
			pid = pedigree_util.getNodeByName(flat_tree, ptr_name).data.id;
		}

		var i;
		if(depth == 1) {
			mother = {"name": ptree.makeid(4), "sex": "F", "top_level": true};
			father = {"name": ptree.makeid(4), "sex": "M", "top_level": true};
			dataset.splice(0, 0, mother);
			dataset.splice(0, 0, father);

			for(i=0; i<dataset.length; i++){
				if(dataset[i].top_level && dataset[i].name !== mother.name && dataset[i].name !== father.name){
					delete dataset[i].top_level;
					dataset[i].noparents = true;
					dataset[i].mother = mother.name;
					dataset[i].father = father.name;
				}
			}
		} else {
			var node_mother = pedigree_util.getNodeByName(flat_tree, tree_node.data.mother);
			var node_father = pedigree_util.getNodeByName(flat_tree, tree_node.data.father);
			var node_sibs = pedigree_util.getAllSiblings(dataset, node);

			// lhs & rhs id's for siblings of this node
			var rid = 10000;
			var lid = tree_node.data.id;
			for(i=0; i<node_sibs.length; i++){
				var sid = pedigree_util.getNodeByName(flat_tree, node_sibs[i].name).data.id;
				if(sid < rid && sid > tree_node.data.id)
					rid = sid;
				if(sid < lid)
					lid = sid;
			}
			var add_lhs = (lid >= tree_node.data.id || (pid == lid && rid < 10000));
			if(opts.DEBUG)
				console.log('lid='+lid+' rid='+rid+' nid='+tree_node.data.id+' ADD_LHS='+add_lhs);
			var midx;
			if( (!add_lhs && node_father.data.id > node_mother.data.id) ||
				(add_lhs && node_father.data.id < node_mother.data.id) )
				midx = pedigree_util.getIdxByName(dataset, node.father);
			else
				midx = pedigree_util.getIdxByName(dataset, node.mother);

			var parent = dataset[midx];
			father = ptree.addsibling(dataset, parent, 'M', add_lhs);
			mother = ptree.addsibling(dataset, parent, 'F', add_lhs);

			var faidx = pedigree_util.getIdxByName(dataset, father.name);
			var moidx = pedigree_util.getIdxByName(dataset, mother.name);
			if(faidx > moidx) {                   // switch to ensure father on lhs of mother
				var tmpfa = dataset[faidx];
				dataset[faidx] = dataset[moidx];
				dataset[moidx] = tmpfa;
			}

			var orphans = pedigree_util.getAdoptedSiblings(dataset, node);
			var nid = tree_node.data.id;
			for(i=0; i<orphans.length; i++){
				var oid = pedigree_util.getNodeByName(flat_tree, orphans[i].name).data.id;
				if(opts.DEBUG)
					console.log('ORPHAN='+i+' '+orphans[i].name+' '+(nid < oid && oid < rid)+' nid='+nid+' oid='+oid+' rid='+rid);
				if((add_lhs || nid < oid) && oid < rid){
					var oidx = pedigree_util.getIdxByName(dataset, orphans[i].name);
					dataset[oidx].mother = mother.name;
					dataset[oidx].father = father.name;
				}
			}
		}

		if(depth == 2) {
			mother.top_level = true;
			father.top_level = true;
		} else if(depth > 2) {
			mother.noparents = true;
			father.noparents = true;
		}
		var idx = pedigree_util.getIdxByName(dataset, node.name);
		dataset[idx].mother = mother.name;
		dataset[idx].father = father.name;
		delete dataset[idx].noparents;

		if('parent_node' in node) {
			var ptr_node = dataset[pedigree_util.getIdxByName(dataset, ptr_name)];
			if('noparents' in ptr_node) {
				ptr_node.mother = mother.name;
				ptr_node.father = father.name;
			}
		}
	};

	// add partner
	ptree.addpartner = function(opts, dataset, name) {
		var root = ptree.roots[opts.targetDiv];
		var flat_tree = pedigree_util.flatten(root);
		var tree_node = pedigree_util.getNodeByName(flat_tree, name);

		var partner = ptree.addsibling(dataset, tree_node.data, tree_node.data.sex === 'F' ? 'M' : 'F', tree_node.data.sex === 'F');
		partner.noparents = true;

		var child = {"name": ptree.makeid(4), "sex": "M"};
		child.mother = (tree_node.data.sex === 'F' ? tree_node.data.name : partner.name);
		child.father = (tree_node.data.sex === 'F' ? partner.name : tree_node.data.name);

		var idx = pedigree_util.getIdxByName(dataset, tree_node.data.name)+2;
		dataset.splice(idx, 0, child);
	};

	// get adjacent nodes at the same depth
	function adjacent_nodes(root, node, excludes) {
		var dnodes = pedigree_util.getNodesAtDepth(pedigree_util.flatten(root), node.depth, excludes);
		var lhs_node, rhs_node;
		for(var i=0; i<dnodes.length; i++) {
			if(dnodes[i].x < node.x)
				lhs_node = dnodes[i];
			if(!rhs_node && dnodes[i].x > node.x)
				rhs_node = dnodes[i];
		}
		return [lhs_node, rhs_node];
	}

	// Delete a person from the drawing, as the table deletes a row (js/family.js, deletePlan): the index case and
	// his/her ancestors refused; with the person, his/her descendants and the partners left with no child, after
	// "Continue". onDone(opts, dataset) with the family without them.
	ptree.delete_person = function(opts, dataset, name, onDone) {
		var plan = family.deletePlan(dataset, name);
		var label = function(n) { var p = family.get(dataset, n); return (p && $.trim(p.display_name || '')) || 'Id. ' + n; };
		var fill = function(text, v) { Object.keys(v).forEach(function(k) { text = String(text).split('{' + k + '}').join(v[k]); }); return text; };
		var L = (typeof lang !== 'undefined' && lang) || {};
		if(plan.locked.length) {
			alert(fill(L.removeIndexLine_alert || '{name}: the index case and his/her ancestors cannot be deleted.', {name: plan.locked.map(label).join(', ')}));
			return null;
		}
		var go = function() { if(onDone) onDone(opts, family.remove(dataset, plan.remove)); };
		if(!plan.extra.length) { go(); return plan; }
		var msg = fill(L.removeBranch_dialog || '{name} has children. Also deleted: {list}.', {name: label(name), list: plan.extra.map(label).join(', ')});
		if(window.gtConfirm) window.gtConfirm(L.removePartnersAndChildren_title || '', msg, go);
		else if(window.confirm(msg)) go();
		return plan;
	};

	// delete a node and descendants (pedigreejs: kept until it is removed, no longer used by GeneTree)
	ptree.delete_node_dataset = function(dataset, node, opts, onDone) {
		var root = ptree.roots[opts.targetDiv];
		var fnodes = pedigree_util.flatten(root);
		var deletes = [];
		var i, j;

		// get d3 data node
		if(node.id === undefined) {
			var d3node = pedigree_util.getNodeByName(fnodes, node.name);
			if(d3node !== undefined)
				node = d3node.data;
		}

		if(node.parent_node) {
			for(i=0; i<node.parent_node.length; i++){
				var parent = node.parent_node[i];
				var ps = [pedigree_util.getNodeByName(dataset, parent.mother.name),
					      pedigree_util.getNodeByName(dataset, parent.father.name)];
				// delete parents
				for(j=0; j<ps.length; j++) {
					if(ps[j].name === node.name || ps[j].noparents !== undefined || ps[j].top_level) {
						dataset.splice(pedigree_util.getIdxByName(dataset, ps[j].name), 1);
						deletes.push(ps[j]);
					}
				}

				var children = parent.children;
				var children_names = $.map(children, function(p, i){return p.name;});
				for(j=0; j<children.length; j++) {
					var child = pedigree_util.getNodeByName(dataset, children[j].name);
					if(child){
						child.noparents = true;
						var ptrs = get_partners(dataset, child);
						var ptr;
						if(ptrs.length > 0)
							ptr = pedigree_util.getNodeByName(dataset, ptrs[0]);
						if(ptr && ptr.mother !== child.mother) {
							child.mother = ptr.mother;
							child.father = ptr.father;
						} else if(ptr) {
							var child_node  = pedigree_util.getNodeByName(fnodes, child.name);
							var adj = adjacent_nodes(root, child_node, children_names);
							child.mother = adj[0] ? adj[0].data.mother : (adj[1] ? adj[1].data.mother : null);
							child.father = adj[0] ? adj[0].data.father : (adj[1] ? adj[1].data.father : null);
						} else {
							dataset.splice(pedigree_util.getIdxByName(dataset, child.name), 1);
						}
					}
				}
			}
		} else {
			dataset.splice(pedigree_util.getIdxByName(dataset, node.name), 1);
		}

		// delete ancestors
		console.log(deletes);
		for(i=0; i<deletes.length; i++) {
			var del = deletes[i];
			var sibs = pedigree_util.getAllSiblings(dataset, del);
			console.log('DEL', del.name, sibs);
			if(sibs.length < 1) {
				console.log('del sibs', del.name, sibs);
				var data_node  = pedigree_util.getNodeByName(fnodes, del.name);
				var ancestors = data_node.ancestors();
				for(j=0; j<ancestors.length; j++) {
					console.log(ancestors[i]);
					if(ancestors[j].data.mother){
						console.log('DELETE ', ancestors[j].data.mother, ancestors[j].data.father);
						dataset.splice(pedigree_util.getIdxByName(dataset, ancestors[j].data.mother.name), 1);
						dataset.splice(pedigree_util.getIdxByName(dataset, ancestors[j].data.father.name), 1);
					}
				}
			}
		}
		// check integrity of mztwins settings
		checkTwins(dataset);

		try	{
			// validate new pedigree dataset
			var newopts = $.extend({}, opts);
			newopts.dataset = ptree.copy_dataset(dataset);
			ptree.validate_pedigree(newopts);
			// check if pedigree is split
			var unconnected = ptree.unconnected(dataset);
		} catch(err) {
			utils.messages('Warning', 'Deletion of this pedigree member is disallowed.')
			throw err;
		}
		if(unconnected.length > 0) {
			// check & warn only if this is a new split
			if(ptree.unconnected(opts.dataset).length === 0) {
				console.error("individuals unconnected to pedigree ", unconnected);
				utils.messages("Warning", "Deleting this will split the pedigree. Continue?", onDone, opts, dataset);
				return;
			}
		}

		if(onDone) {
			onDone(opts, dataset);
		}
		return dataset;
	};

	ptree.makeid = function(len) {
	    var text = "";
	    var possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
	    for( var i=0; i < len; i++ )
	        text += possible.charAt(Math.floor(Math.random() * possible.length));
	    return text;
	};

}(window.ptree = window.ptree || {}, jQuery));
