function check(ok, message) {
  if (!ok)
    throw Object.assign(new Error(message), {
      status: 400,
    })
}
function valid(t) {
  return (
    typeof t === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t) &&
    Number.isFinite(Date.parse(t + 'Z')) &&
    new Date(t + 'Z').toISOString().slice(0, 16) === t
  )
}
// State festival ki stored clock se nikalti hai, laptop ke waqt se nahi.
function state(event, clock) {
  if (!event.published) return 'Draft'
  if (clock < event.opening) return 'Upcoming'
  if (clock < event.closing) return 'Open'
  return 'Closed'
}
function str(x) {
  check(typeof x === 'string' && x.trim(), 'Complete all required fields.')
  return x.trim()
}
// Save se pehle tamam events ki limits aur registration timings check karo.
function validate(festival) {
  check(
    valid(festival.date + 'T00:00') && valid(festival.clock),
    'Invalid festival date or clock.',
  )
  const windows = new Map()
  for (const e of festival.events) {
    check(/^[A-Z0-9]+$/.test(e.code), 'Use uppercase letters and digits for Code.')
    check(['Workshop', 'Competition'].includes(e.format), 'Invalid format.')
    check(
      Number.isInteger(e.capacity) && e.capacity >= 1 && e.capacity <= 26,
      'Capacity must be 1–26 whole entries.',
    )
    check(
      Number.isInteger(e.fee) && e.fee >= 0 && e.fee <= 4000,
      'Entry fee must be 0–4000 whole rupees.',
    )
    check(
      valid(e.opening) &&
        valid(e.closing) &&
        e.opening < e.closing &&
        e.closing < festival.date + 'T00:00',
      e.code + ' requires opening before closing and closing before festival midnight.',
    )
    if (e.published && e.format === 'Competition') {
      if (!windows.has(e.owner)) windows.set(e.owner, [])
      // Har organizer ki competition opening par +1 aur closing par -1 count hota hai.
      windows.get(e.owner).push([e.opening, 1], [e.closing, -1])
    }
  }
  // Same minute par closing pehle count hoti hai. Is liye milne wali windows overlap nahi kartin.
  for (const list of windows.values()) {
    let n = 0
    for (const [, delta] of list.sort(([a, x], [b, y]) => (a === b ? x - y : a < b ? -1 : 1)))
      check(
        (n += delta) <= 2,
        'This organizer would have three competitions open simultaneously.',
      )
  }
}
// Sirf owner apne event ko edit, publish ya unpublish kar sakta hai.
function change(festival, organizer, action, input) {
  const existingEvent = festival.events.find((e) => e.code === input.code)
  if (action === 'create') {
    check(!existingEvent, 'Code already exists.')
    check(typeof input.code === 'string' && input.code, 'Code required.')
  } else {
    check(
      existingEvent && existingEvent.owner === organizer.id,
      'Event unavailable or access denied.',
    )
  }
  const event = existingEvent || {
    code: input.code,
    owner: organizer.id,
    published: false,
  }
  // Published event khulne ke baad sirf title aur description badal sakte hain.
  const started = festival.clock >= event.opening
  if (action === 'publish' || action === 'unpublish') {
    check(!started, 'Publication can change only before opening.')
    event.published = action === 'publish'
    if (event.published) festival.locked = true
  } else {
    event.title = str(input.title)
    event.description = str(input.description)
    for (const k of ['format', 'capacity', 'fee', 'opening', 'closing']) {
      if (event.published && started)
        check(
          input[k] === undefined || input[k] === event[k],
          'Only title and description can change after opening.',
        )
      else event[k] = input[k]
    }
    if (!existingEvent) festival.events.push(event)
  }
  validate(festival)
}
module.exports = {
  check,
  str,
  state,
  validate,
  change,
}
