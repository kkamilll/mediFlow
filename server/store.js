// Magazyn danych w MongoDB dla core/handlers.js.
const Prescription = require('./models/Prescription');

const plain = doc => doc && doc.toObject();

module.exports = {
  list: async () => (await Prescription.find().sort({ createdAt: -1 })).map(plain),
  find: async (pesel, pin) => plain(await Prescription.findOne({ pesel, pin })),
  pins: pesel => Prescription.distinct('pin', { pesel }),
  create: async data => plain(await Prescription.create(data)),

  // Zapis tylko przy niezmienionej wersji, więc dwie równoczesne realizacje nie wydadzą leku dwa razy.
  async update({ _id, __v, status, medications, sales }) {
    const updated = await Prescription.findOneAndUpdate(
      { _id, __v: __v ?? null },
      { $set: { status, medications, sales }, $inc: { __v: 1 } }
    );
    return Boolean(updated);
  },

  remove: async id => Boolean(await Prescription.findByIdAndDelete(id)),
  removeUsed: async () => (await Prescription.deleteMany({ status: 'used' })).deletedCount
};
