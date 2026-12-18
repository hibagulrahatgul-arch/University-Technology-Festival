const { Schema } = require('mongoose')
const crypto = require('node:crypto')
const uid = () => crypto.randomUUID()
const base = { _id: { type: String, default: uid }, code: { type: String, required: true } }
const person = { _id: false, id: String, name: String, division: String }
function models(connection) {
  function define(name, fields, indexes) {
    const schema = new Schema(
      { ...base, ...fields },
      { versionKey: false, strict: 'throw', autoIndex: false },
    )
    for (const index of indexes) schema.index(...index)
    return connection.model(name, schema, name)
  }
  return {
    teams: define(
      'teams',
      { name: String, captain: String, members: [String], createdAt: String },
      [[{ code: 1, members: 1 }, { unique: true }]],
    ),
    invitations: define(
      'invitations',
      {
        teamId: String,
        teamName: String,
        sender: String,
        recipient: String,
        sentAt: String,
        outcomeAt: String,
        status: String,
      },
      [
        [
          { teamId: 1, recipient: 1 },
          { unique: true, partialFilterExpression: { status: 'Pending' } },
        ],
        [{ recipient: 1, status: 1 }],
      ],
    ),
    entries: define(
      'entries',
      {
        format: String,
        teamId: String,
        teamName: String,
        roster: [person],
        captain: String,
        division: String,
        sequence: Number,
        status: String,
        active: Boolean,
        submittedAt: String,
        confirmedAt: String,
        withdrawnAt: String,
        withdrawnBy: String,
        reason: String,
        expiredAt: String,
      },
      [
        [
          { code: 1, 'roster.id': 1 },
          { unique: true, partialFilterExpression: { active: true } },
        ],
        [{ sequence: 1 }, { unique: true }],
        [{ code: 1, status: 1 }],
      ],
    ),
    notices: define(
      'notices',
      {
        recipient: String,
        type: String,
        title: String,
        teamId: String,
        teamName: String,
        entryId: String,
        message: String,
        time: String,
        read: Boolean,
        readAt: String,
        sequence: Number,
        key: String,
      },
      [[{ key: 1 }, { unique: true }], [{ recipient: 1, sequence: -1 }]],
    ),
  }
}
module.exports = { models, uid }
