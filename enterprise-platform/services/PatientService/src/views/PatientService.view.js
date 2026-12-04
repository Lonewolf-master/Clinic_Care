class PatientServiceView {
  static formatOne(item) {
    return {
      id: item.id,
      name: item.name,
      createdAt: item.createdAt,
    };
  }

  static formatMany(items) {
    return {
      count: items.length,
      data: items.map((item) => this.formatOne(item)),
    };
  }
}

module.exports = PatientServiceView;
