/* Compute capacity qualification: off-takers leasing GPU capacity, colocation space and power, or both, rather than buying hardware.
   v4 (Dec 9 2026): end user behind a broker, colocation needs, service model, storage and network, SLA and support,
   security and data residency, credit support and decision process. */
(function () {
  var Q = window.VQ, yes = Q.yes;
  var shared = function (v) { return v.accessModel && v.accessModel !== 'Internal staff only'; };
  var gpu = function (v) { return v.dealType !== 'Colocation space and power for our own hardware'; };
  var colo = function (v) { return !!v.dealType && v.dealType !== 'GPU compute capacity (the operator provides the GPUs)'; };
  // Shows a section's questions only when they apply, with a short note otherwise (the form has no section-level switch).
  var only = function (cond, skip, fields) {
    return [{ t: 'note', l: skip, show: function (v) { return !cond(v); } }].concat(fields.map(function (f) {
      var own = f.show; return Object.assign({}, f, { show: function (row, v) { v = v || row; return cond(v) && (!own || own(row, v)); } });
    }));
  };
  var notEndUser = function (v) { return !!v.role && v.role !== 'Off-taker (we will consume the capacity)'; };
  window.VETTING_SCHEMAS.compute = {
    id: 'compute', version: 4, prefix: 'CQ', entityField: 'offtakerName',
    title: 'Compute Capacity Qualification',
    prefill: [['e', 'subEmail'], ['c', 'offtakerName']],
    next: [
      'A named reviewer screens the off-taker, its owners and its signatory against U.S., UK and EU sanctions and export lists.',
      'We assess credit and funding, then match the requirement against qualified capacity in the network.',
      'Nothing is shared with any operator until the opportunity is qualified and you agree to proceed. A mutual NDA is available on request.'
    ],
    sections: [
      { title: 'You & the off-taker', short: 'Off-taker', tag: 'Held in confidence',
        intro: 'What you share is used solely to qualify this opportunity and is never disclosed to a counterparty without your agreement.',
        fields: [
          { t: 'select', n: 'role', l: 'Your role', req: true, full: true, o: ['Off-taker (we will consume the capacity)', 'Advisor or broker acting for an off-taker', 'Neocloud or reseller of capacity'] },
          { t: 'select', n: 'dealType', l: 'What are you looking for?', req: true, full: true, o: ['GPU compute capacity (the operator provides the GPUs)', 'Colocation space and power for our own hardware', 'Both'] },
          { t: 'text', n: 'offtakerName', l: 'Off-taker legal name', req: true },
          { t: 'url', n: 'offtakerWebsite', l: 'Off-taker website', req: true, ph: 'https://' },
          { t: 'text', n: 'offtakerReg', l: 'Company registration number', req: true },
          { t: 'country', n: 'offtakerCountry', l: 'Country of incorporation', req: true },
          { t: 'country', n: 'offtakerHqCountry', l: 'Headquarters country', req: true },
          { t: 'text', n: 'offtakerUltParent', l: 'Ultimate parent company (if any)' },
          { t: 'country', n: 'offtakerUltParentCountry', l: 'Country of ultimate parent HQ', req: function (v) { return !!(v.offtakerUltParent || '').trim(); } },
          { t: 'text', n: 'offtakerContact', l: 'Off-taker decision maker (name, title)', req: true },
          { t: 'text', n: 'endUserName', l: 'End user legal name (the company that will run workloads on the capacity)', req: notEndUser, show: notEndUser, full: true, hint: 'If you resell or broker the capacity, name who will actually use it.' },
          { t: 'country', n: 'endUserCountry', l: 'End user headquarters country', req: notEndUser, show: notEndUser },
          { t: 'yesno', n: 'endUserAware', l: 'Does the end user know this enquiry is being made on its behalf?', req: notEndUser, show: notEndUser },
          { t: 'yesno', n: 'ndaNeeded', l: 'Do you need a mutual NDA before sharing further detail?', req: true }
        ].concat(Q.submitter) },

      { title: 'GPU capacity requirement', short: 'GPU capacity', tag: 'Cluster specification',
        fields: only(gpu, 'Not needed for a colocation-only request. Continue to the next section.', [
          { t: 'select', n: 'gpuModel', l: 'GPU model', req: gpu, o: ['H100', 'H200', 'B200', 'B300', 'GB200 NVL72', 'GB300 NVL72', 'MI300X / MI355X', 'Flexible'] },
          { t: 'number', n: 'totalGpus', l: 'Total GPUs at launch', req: gpu },
          { t: 'number', n: 'numClusters', l: 'Number of clusters' },
          { t: 'number', n: 'gpusPerCluster', l: 'GPUs per cluster' },
          { t: 'area', n: 'rampSchedule', l: 'Ramp schedule', hint: 'How many GPUs you need by which date, if the capacity comes in phases.' },
          { t: 'select', n: 'serviceModel', l: 'How do you want to use it?', req: gpu, o: ['Bare metal', 'Managed Kubernetes', 'Managed Slurm', 'Virtual machines', 'Flexible'] },
          { t: 'select', n: 'tenancy', l: 'Tenancy', req: gpu, o: ['Dedicated cluster, not shared with anyone', 'Dedicated nodes in a shared facility', 'Flexible'] },
          { t: 'number', n: 'initialMW', l: 'Initial power required (MW)' },
          { t: 'number', n: 'scaleMW', l: 'Scale potential (MW)' },
          { t: 'select', n: 'fabric', l: 'GPU-to-GPU fabric', o: ['InfiniBand', 'Spectrum-X / RoCE Ethernet', 'Flexible'] },
          { t: 'select', n: 'fabricSpeed', l: 'Fabric speed per GPU', o: ['400 Gb/s', '800 Gb/s', 'Flexible'] },
          { t: 'yesno', n: 'nonBlocking', l: 'Do you need a non-blocking (full bisection bandwidth) fabric?' },
          { t: 'select', n: 'cooling', l: 'Cooling', o: ['Air', 'Direct liquid cooling', 'Flexible'] },
          { t: 'text', n: 'trainInfer', l: 'Training vs inference split', ph: 'e.g. 70 / 30' },
          { t: 'yesno', n: 'storageNeeded', l: 'Additional storage required?' },
          { t: 'number', n: 'storageTb', l: 'Storage needed (TB)', show: yes('storageNeeded') },
          { t: 'multi', n: 'storageType', l: 'Type of storage', show: yes('storageNeeded'), o: ['High-performance parallel file system', 'Object storage', 'Local NVMe on each node', 'Not sure yet'] },
          { t: 'text', n: 'storagePerf', l: 'Storage throughput needed', show: yes('storageNeeded'), ph: 'e.g. GB/s read for training data' },
          { t: 'text', n: 'egress', l: 'Internet bandwidth needed', ph: 'e.g. 10 Gb/s, or data you move out each month' },
          { t: 'yesno', n: 'privateConnect', l: 'Do you need a private connection to your own network or cloud?' },
          { t: 'area', n: 'softwareStack', l: 'Software you need on the cluster', hint: 'For example CUDA version, NVIDIA AI Enterprise, container platform, schedulers, monitoring.' },
          { t: 'area', n: 'acceptanceTest', l: 'How will you accept the cluster before billing starts?', hint: 'For example a burn-in period, NCCL or MLPerf benchmark targets, or a trial on your own workload.' }
        ]) },

      { title: 'Colocation requirement', short: 'Colocation', tag: 'Space, power and cooling',
        fields: only(colo, 'Not needed unless you are bringing your own hardware. Continue to the next section.', [
          { t: 'number', n: 'coloItMW', l: 'IT load needed (MW)', req: colo },
          { t: 'number', n: 'rackDensityKw', l: 'Power per rack (kW)', req: colo, ph: 'e.g. 130 for GB200 NVL72' },
          { t: 'number', n: 'coloRacks', l: 'Number of racks' },
          { t: 'select', n: 'coloCooling', l: 'Cooling your hardware needs', req: colo, o: ['Air', 'Rear-door heat exchangers', 'Direct-to-chip liquid cooling', 'Immersion', 'Not sure yet'] },
          { t: 'select', n: 'redundancy', l: 'Power redundancy', o: ['N', 'N+1', '2N', 'Flexible'] },
          { t: 'select', n: 'tier', l: 'Facility tier', o: ['Tier III', 'Tier IV', 'No preference'] },
          { t: 'date', n: 'powerReady', l: 'Date power must be live', req: colo },
          { t: 'date', n: 'hardwareArrival', l: 'Date your hardware arrives on site' },
          { t: 'text', n: 'hardwareOwner', l: 'Who owns the hardware going in?', req: colo, hint: 'The legal owner of the servers, if not the off-taker.' },
          { t: 'area', n: 'carriers', l: 'Network carriers and cross-connects you need' },
          { t: 'yesno', n: 'remoteHands', l: 'Do you need remote hands or managed operations on site?' },
          { t: 'area', n: 'coloScale', l: 'Expansion rights you want', hint: 'Extra MW or racks you want held for you, and by when.' }
        ]) },

      { title: 'Location, service and security', short: 'Location', tag: 'Where and how it runs',
        fields: [
          { t: 'text', n: 'primaryLocation', l: 'Primary location preference' },
          { t: 'area', n: 'acceptableLocations', l: 'Acceptable locations', hint: 'Regions or countries you would accept, and any you cannot accept.' },
          { t: 'text', n: 'latency', l: 'Latency or separation requirements' },
          { t: 'area', n: 'dataResidency', l: 'Data that must stay in a specific country', hint: 'Leave blank if none.' },
          { t: 'multi', n: 'regulatedData', l: 'Will any of this data be on the capacity?', req: true, o: ['Personal data', 'Health data', 'Financial or payment data', 'Government data', 'None of these'] },
          { t: 'multi', n: 'certsRequired', l: 'Certifications the operator must hold', req: true, o: ['SOC 2 Type II', 'ISO 27001', 'HIPAA', 'PCI DSS', 'FedRAMP', 'None required'] },
          { t: 'select', n: 'uptimeSla', l: 'Uptime you need in the contract', req: true, o: ['99.0%', '99.5%', '99.9%', '99.99%', 'Not set yet'] },
          { t: 'select', n: 'supportLevel', l: 'Support you need', req: true, o: ['Business hours', '24/7 with set response times', '24/7 with a named engineer', 'Not set yet'] }
        ] },

      { title: 'Commercial terms', short: 'Terms', tag: 'Structure',
        fields: [
          { t: 'select', n: 'leaseStructure', l: 'Contract structure', req: true, o: ['Reserved capacity / take-or-pay', 'Bare-metal lease', 'Managed cloud', 'Operating lease', 'Finance lease', 'Other'] },
          { t: 'number', n: 'termMonths', l: 'Term (months)', req: true },
          { t: 'text', n: 'targetPrice', l: 'Target price', ph: '$ per GPU-hour, per month, or per kW per month for colocation' },
          { t: 'select', n: 'currency', l: 'Contract currency', req: true, o: ['USD', 'EUR', 'GBP', 'AUD', 'Other'] },
          { t: 'select', n: 'paymentTerms', l: 'Billing you expect', req: true, o: ['Monthly in advance', 'Quarterly in advance', 'Monthly in arrears', 'Other'] },
          { t: 'text', n: 'renewal', l: 'Renewal or extension options you want' },
          { t: 'yesno', n: 'refreshOption', l: 'Do you want the option to move to newer GPUs during the term?', show: gpu },
          { t: 'select', n: 'contractValue', l: 'Estimated contract value', req: true, o: ['Under $1M', '$1M – $10M', '$10M – $50M', '$50M – $250M', '$250M+'] },
          { t: 'select', n: 'prepay', l: 'Prepayment capacity', req: true, o: ['Three months or more', 'One to two months', 'Security deposit only', 'No prepayment'] },
          { t: 'yesno', n: 'takeOrPay', l: 'Willing to sign take-or-pay?', req: true },
          { t: 'date', n: 'goLive', l: 'Target go-live', req: true },
          { t: 'date', n: 'decisionDate', l: 'When you plan to sign', req: true },
          { t: 'area', n: 'decisionProcess', l: 'Who approves the contract, and what are the steps?', req: true },
          { t: 'yesno', n: 'otherProviders', l: 'Are you comparing other providers?', req: true },
          { t: 'text', n: 'currentProvider', l: 'Current capacity provider (if any)' }
        ] },

      { title: 'Credit & funding', short: 'Credit', tag: 'Ability to pay',
        why: 'Operators commit capital against your contract. We confirm the off-taker can pay for the full term before introducing anyone.',
        fields: [
          { t: 'multi', n: 'fundingSources', l: 'How will the contract be funded?', req: true, o: ['Operating cash flow', 'Cash on balance sheet', 'Equity (VC / PE)', 'Debt facility', 'Parent company guarantee', 'Customer revenue under contract', 'Other'] },
          { t: 'select', n: 'budgetStatus', l: 'Budget status', req: true, o: ['Approved', 'In approval', 'Exploratory'] },
          { t: 'select', n: 'pof', l: 'Proof of funds / credit', req: true, o: ['Available now', 'Available on request', 'In process', 'Not yet available'] },
          { t: 'yesno', n: 'financials', l: 'Audited financial statements available?', req: true },
          { t: 'text', n: 'creditRating', l: 'Credit rating (if any)', ph: 'Agency and rating' },
          { t: 'select', n: 'revenue', l: 'Annual revenue of the off-taker', req: true, o: ['Pre-revenue', 'Under $10M', '$10M – $100M', '$100M – $1B', 'Over $1B'] },
          { t: 'multi', n: 'creditSupport', l: 'Credit support you can offer', req: true, o: ['Security deposit', 'Letter of credit', 'Parent company guarantee', 'Prepayment', 'Escrow', 'None'] },
          { t: 'text', n: 'billingEntity', l: 'Legal entity that will be billed', req: true, hint: 'If different from the off-taker, name it and its country.' },
          { t: 'yesno', n: 'guarantor', l: 'Will a parent or third party guarantee the contract?', req: true },
          { t: 'text', n: 'guarantorName', l: 'Guarantor legal name', req: yes('guarantor'), show: yes('guarantor') },
          { t: 'text', n: 'signatory', l: 'Who signs the contract (name, title)', req: true }
        ] },

      { title: 'Ownership & control', short: 'Ownership', tag: 'Beneficial owners',
        fields: [Q.ubos].concat(Q.governance) },

      { title: 'Workloads & access', short: 'Workloads', tag: 'End use',
        fields: [
          { t: 'area', n: 'workloads', l: 'What will the capacity be used for?', req: true, hint: 'The application, the operator and the scale.' },
          { t: 'multi', n: 'useCategories', l: 'Select all that apply', req: true, o: ['AI training', 'AI inference', 'Fine-tuning', 'HPC / simulation', 'Rendering', 'Research', 'Other'] },
          { t: 'select', n: 'accessModel', l: 'Who will have access to the compute?', req: true, o: ['Internal staff only', 'Named enterprise customers under contract', 'Self-serve public cloud', 'Mixed'] },
          { t: 'area', n: 'accessCountries', l: 'Every country users will access the capacity from', req: true },
          { t: 'yesno', n: 'downstreamKyc', l: 'Do you run KYC and denied-party screening on every customer before granting access?', req: shared, show: shared, full: true }
        ] },

      { title: 'Export compliance screening', short: 'Screening', tag: 'U.S. EAR · UK · EU', numbered: true,
        fields: Q.exportScreens('the capacity').concat([
          { t: 'area', n: 'screenNotes', l: 'Notes on any "Yes" answer', req: function (v) { return ['scrWeapons', 'scrMilitary', 'scrSanctionedCountry', 'scrDeniedParty', 'scrD5', 'scrSupercomputer', 'scrTrainingD5', 'scrRemoteAccess', 'certHqOwnership'].some(function (k) { return v[k] === 'Yes'; }); } }
        ]) },

      { title: 'Attestation & signature', short: 'Sign', tag: 'Binding declaration',
        fields: Q.attestation() }
    ]
  };
})();
