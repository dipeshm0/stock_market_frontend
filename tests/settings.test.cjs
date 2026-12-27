const { settingsFor } = require('../.test-dist/SettingsDrawer')

function destinations(role, hasRoom = true) {
  return Object.fromEntries(
    settingsFor(role, hasRoom).map(({ label, children }) => [label, children.map((item) => item.label)])
  )
}

const staffExams = [
  'Examination Management',
  'Create Examination',
  'Live Examination',
  'Examination Results',
]
const staffAnalytics = ['Behaviour Analytics', 'Student Mistakes']

test('admin navigation contains every management and training page once', () => {
  expect(destinations('admin')).toEqual({
    Workspace: ['Classrooms', 'Accounts', 'Institute Settings'],
    'Market Management': ['Stocks', 'International Settings', 'Market Presets', 'Trading Rules'],
    Examinations: staffExams,
    'Analytics & Reports': staffAnalytics,
    'Data Management': [
      'Storage Overview',
      'Batch Management',
      'Trading Data Reset',
      'Batch Reset',
      'Factory Reset',
      'Backup & Restore',
      'Reset History',
    ],
    System: ['Audit Logs'],
  })
})

test('teachers keep classroom and training access without admin controls', () => {
  expect(destinations('teacher')).toEqual({
    Workspace: ['Classrooms'],
    'Market Management': ['Trading Rules'],
    Examinations: staffExams,
    'Analytics & Reports': staffAnalytics,
  })
})

test('student destinations are personal exams and analytics only', () => {
  expect(destinations('student')).toEqual({
    Examinations: ['My Examinations', 'Examination Results'],
    'Analytics & Reports': ['Trading Insights', 'My Mistakes'],
  })
})

test('without a classroom only independent destinations remain', () => {
  expect(destinations('admin', false)).toEqual({
    Workspace: ['Classrooms', 'Accounts', 'Institute Settings'],
    'Market Management': ['Stocks', 'International Settings', 'Market Presets'],
    'Data Management': [
      'Storage Overview',
      'Batch Management',
      'Trading Data Reset',
      'Batch Reset',
      'Factory Reset',
      'Backup & Restore',
      'Reset History',
    ],
    System: ['Audit Logs'],
  })
  expect(destinations('teacher', false)).toEqual({ Workspace: ['Classrooms'] })
  expect(destinations('student', false)).toEqual({})
})

test.each(['admin', 'teacher', 'student'])('%s has unique menu IDs and no empty groups', (role) => {
  const groups = settingsFor(role, true)
  const nodes = groups.flatMap((group) => [group, ...group.children])
  expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length)
  for (const group of groups) {
    expect(group.icon).toBeDefined()
    expect(group.children.length).toBeGreaterThan(0)
    for (const item of group.children) expect(item.action).toBeTruthy()
  }
})
