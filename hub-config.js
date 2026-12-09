/* Public settings for the desk console. The key is the project's publishable (anon) key, the same one review.js uses.
   Row level security, not this key, decides what a signed-in reviewer can read or change. */
window.HUB_SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0cGtocHhocXpncnVvcnJ1cGF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxMDMxNjYsImV4cCI6MjA5NDY3OTE2Nn0.1TjVRSpoNGTk6cs4cR2CA3vxAD3aLTTkNZW0IYgkkws';
window.HUB_CATEGORIES = [
  { key: 'entity', label: 'Company and registration' }, { key: 'ownership', label: 'Ownership, management and board' },
  { key: 'transaction', label: 'Order details and rollout schedule' }, { key: 'end_use', label: 'End user, workloads and end use' },
  { key: 'site', label: 'Data center and networking' }, { key: 'screening', label: 'Export screening answers' },
  { key: 'financial', label: 'Funding and financial references' }, { key: 'tax', label: 'Tax forms and certificates' },
  { key: 'insurance', label: 'Insurance certificates' }, { key: 'identity', label: 'Owner identity documents', restricted: true },
  { key: 'documents', label: 'Other compliance documents' }
];
