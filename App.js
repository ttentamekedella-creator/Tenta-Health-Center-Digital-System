import React, { useState, useEffect } from "react";
import {
  View, Text, TextInput, ScrollView,
  TouchableOpacity, Alert, StyleSheet
} from "react-native";

import {
  ref, push, set, update, onValue
} from "firebase/database";

import {
  onAuthStateChanged, signInAnonymously
} from "firebase/auth";

import { database, auth } from "./firebase";

const ROOT = "healthCenterDemo";

const DEPARTMENTS = [
  "Card Room", "OPD", "MCH", "ANC", "PNC",
  "Family Planning", "Laboratory", "Pharmacy",
  "Cashier", "Emergency", "Injection", "Dressing",
  "Radiology", "Minor Surgery", "Nutrition",
  "TB Clinic", "ART Clinic", "Management"
];

const ITEMS = {
  Laboratory: [
    "CBC", "Hgb", "Blood Film", "Blood Group",
    "Malaria", "Urinalysis", "Stool Examination",
    "Blood Sugar", "HIV", "HBsAg", "HCV",
    "VDRL", "Creatinine", "Urea", "ALT", "AST"
  ],
  Pharmacy: [
    "Drug Dispensing", "Prescription Review",
    "Medication Refill", "Other Medication"
  ],
  Radiology: [
    "X-Ray", "Ultrasound", "Other Imaging"
  ],
  Cashier: [
    "Registration Fee", "Laboratory Payment",
    "Drug Payment", "X-Ray Payment",
    "Ultrasound Payment", "Other Payment"
  ],
  Injection: [
    "Injection", "IV Medication", "Other Service"
  ],
  Dressing: [
    "Wound Dressing", "Bandage", "Other Dressing"
  ],
  "Minor Surgery": [
    "Minor Surgery", "Wound Care", "Suturing"
  ],
  OPD: ["Medical Consultation", "Follow-up"],
  MCH: ["MCH Service", "Other MCH Service"],
  ANC: ["ANC Visit", "ANC Follow-up"],
  PNC: ["PNC Visit", "PNC Follow-up"],
  "Family Planning": [
    "Family Planning Service", "Counseling"
  ],
  Emergency: [
    "Emergency Service", "Other Emergency"
  ],
  Nutrition: [
    "Nutrition Assessment", "Nutrition Service"
  ],
  "TB Clinic": [
    "TB Follow-up", "TB Investigation"
  ],
  "ART Clinic": [
    "ART Follow-up", "ART Service"
  ]
};

const normalize = value =>
  String(value || "").trim().toLowerCase();

const getItems = order => {
  if (order.items) {
    return Object.entries(order.items).map(
      ([key, item]) => ({
        key,
        name: item.name || "Service",
        status: item.status || "Pending",
        result: item.result || ""
      })
    );
  }

  return [{
    key: "legacy",
    name: order.item || "Service",
    status: order.status || "Pending",
    result: order.result || ""
  }];
};

const pending = order =>
  getItems(order).some(
    item => item.status !== "Completed"
  );

const completed = order =>
  getItems(order).every(
    item => item.status === "Completed"
  );

export default function App() {

  const [user, setUser] = useState(null);
  const [department, setDepartment] = useState("");
  const [screen, setScreen] = useState("home");

  const [patients, setPatients] = useState({});
  const [orders, setOrders] = useState({});

  const [name, setName] = useState("");
  const [card, setCard] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");

  const [search, setSearch] = useState("");
  const [inboxSearch, setInboxSearch] = useState("");
  const [resultSearch, setResultSearch] = useState("");

  const [selected, setSelected] = useState(null);
  const [historyPatient, setHistoryPatient] =
    useState(null);

  const [target, setTarget] = useState("");
  const [selectedItems, setSelectedItems] =
    useState([]);

  const [diagnosis, setDiagnosis] = useState("");
  const [details, setDetails] = useState("");
  const [results, setResults] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      currentUser => {
        if (currentUser) {
          setUser(currentUser);
        } else {
          signInAnonymously(auth).catch(error =>
            Alert.alert(
              "Authentication Error",
              error.message
            )
          );
        }
      }
    );

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const offPatients = onValue(
      ref(database, ROOT + "/patients"),
      snapshot =>
        setPatients(snapshot.val() || {}),
      error =>
        Alert.alert("Patients Error", error.message)
    );

    const offOrders = onValue(
      ref(database, ROOT + "/orders"),
      snapshot =>
        setOrders(snapshot.val() || {}),
      error =>
        Alert.alert("Orders Error", error.message)
    );

    return () => {
      offPatients();
      offOrders();
    };
  }, [user]);

  const savePatient = async () => {
    if (!name.trim() || !card.trim()) {
      Alert.alert(
        "Required",
        "Enter patient name and card number."
      );
      return;
    }

    if (busy) return;

    const exists = Object.values(patients).some(
      patient =>
        normalize(patient.card) === normalize(card)
    );

    if (exists) {
      Alert.alert(
        "Duplicate Card",
        "This card number is already registered."
      );
      return;
    }

    setBusy(true);

    try {
      const patientRef = push(
        ref(database, ROOT + "/patients")
      );

      await set(patientRef, {
        name: name.trim(),
        card: card.trim(),
        age: age.trim(),
        sex: sex.trim(),
        createdAt: Date.now(),
        registeredBy: user.uid
      });

      setName("");
      setCard("");
      setAge("");
      setSex("");

      Alert.alert(
        "Success",
        "Patient registered successfully."
      );

      setScreen("home");
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  const sendOrder = async () => {
    if (
      !selected ||
      !target ||
      selectedItems.length === 0
    ) {
      Alert.alert(
        "Required",
        "Select a patient, department and service."
      );
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const orderRef = push(
        ref(database, ROOT + "/orders")
      );

      const itemMap = {};

      selectedItems.forEach((item, index) => {
        itemMap["test_" + index] = {
          name: item,
          status: "Pending",
          result: ""
        };
      });

      await set(orderRef, {
        patientId: selected.id,
        patientName: selected.name,
        card: selected.card,
        age: selected.age || "",
        sex: selected.sex || "",
        from: department,
        target: target,
        items: itemMap,
        item: selectedItems.join(", "),
        diagnosis: diagnosis.trim(),
        details: details.trim(),
        status: "Pending",
        result: "",
        createdAt: Date.now(),
        createdBy: user.uid
      });

      Alert.alert(
        "Order Sent",
        "Order successfully sent to " + target
      );

      setTarget("");
      setSelectedItems([]);
      setDiagnosis("");
      setDetails("");
      setSelected(null);
      setScreen("home");

    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  const saveResult = async (order, item) => {
    const resultKey = order.id + "_" + item.key;
    const value = (results[resultKey] || "").trim();

    if (!value) {
      Alert.alert(
        "Required",
        "Enter the result or service response."
      );
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const updatedItems = getItems(order).map(x => ({
        ...x,
        status:
          x.key === item.key
            ? "Completed"
            : x.status,
        result:
          x.key === item.key
            ? value
            : x.result
      }));

      const allDone = updatedItems.every(
        x => x.status === "Completed"
      );

      const summary = updatedItems
        .filter(x => x.result)
        .map(x => x.name + ": " + x.result)
        .join(" | ");

      const patch = {};

      patch["items/" + item.key + "/name"] =
        item.name;

      patch["items/" + item.key + "/result"] =
        value;

      patch["items/" + item.key + "/status"] =
        "Completed";

      patch.status = allDone
        ? "Completed"
        : "Pending";

      patch.result = summary;
      patch.lastUpdatedAt = Date.now();
      patch.lastUpdatedBy = user.uid;

      if (allDone) {
        patch.completedAt = Date.now();
        patch.completedBy = user.uid;
      }

      await update(
        ref(database, ROOT + "/orders/" + order.id),
        patch
      );

      setResults(old => {
        const copy = { ...old };
        delete copy[resultKey];
        return copy;
      });

      Alert.alert(
        "Success",
        "Result saved and returned to " + order.from
      );

    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  const button = (title, action) => (
    <TouchableOpacity
      style={styles.button}
      onPress={action}
    >
      <Text style={styles.buttonText}>
        {title}
      </Text>
    </TouchableOpacity>
  );

  const input = (placeholder, value, setter) => (
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      value={value}
      onChangeText={setter}
    />
  );

  const heading = title => (
    <Text style={styles.heading}>{title}</Text>
  );

  const notice = title => (
    <Text style={styles.notice}>{title}</Text>
  );

  const selectItem = (value, active, action) => (
    <TouchableOpacity
      key={value}
      style={[
        styles.test,
        active && styles.selected
      ]}
      onPress={action}
    >
      <Text>{active ? "✓ " : ""}{value}</Text>
    </TouchableOpacity>
  );

  if (!user) {
    return (
      <View style={styles.center}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!department) {
    return (
      <ScrollView style={styles.container}>
        <Text style={styles.title}>
          TENTA HEALTH CENTER
        </Text>

        <Text style={styles.subtitle}>
          DIGITAL HEALTH CENTER SYSTEM
        </Text>

        {DEPARTMENTS.map(d => (
          <View key={d}>
            {button(d, () => {
              setDepartment(d);
              setScreen("home");
              setSearch("");
              setInboxSearch("");
              setResultSearch("");
            })}
          </View>
        ))}
      </ScrollView>
    );
  }

  const patientList = Object.entries(patients)
    .map(([id, patient]) => ({
      id,
      ...patient
    }))
    .filter(patient => {
      if (!search.trim()) return true;

      return (
        normalize(patient.card).includes(
          normalize(search)
        ) ||
        normalize(patient.name).includes(
          normalize(search)
        )
      );
    })
    .sort(
      (a, b) =>
        (b.createdAt || 0) - (a.createdAt || 0)
    );

  const orderList = Object.entries(orders)
    .map(([id, order]) => ({
      id,
      ...order
    }))
    .sort(
      (a, b) =>
        (b.createdAt || 0) - (a.createdAt || 0)
    );

  const incomingOrders = orderList.filter(
    order =>
      order.target === department &&
      pending(order)
  );

  const returnedOrders = orderList.filter(
    order =>
      order.from === department &&
      getItems(order).some(
        item => item.status === "Completed"
      )
  );

  const visibleIncoming = incomingOrders.filter(
    order =>
      !inboxSearch.trim() ||
      normalize(order.card) ===
        normalize(inboxSearch)
  );

  const visibleReturned = returnedOrders.filter(
    order =>
      !resultSearch.trim() ||
      normalize(order.card) ===
        normalize(resultSearch)
  );

  const availableTargets = DEPARTMENTS.filter(
    d =>
      d !== department &&
      d !== "Card Room" &&
      d !== "Management"
  );

  const patientHistory = historyPatient
    ? orderList.filter(
        order =>
          order.patientId === historyPatient.id ||
          normalize(order.card) ===
            normalize(historyPatient.card)
      )
    : [];

  return (
    <ScrollView style={styles.container}>

      <Text style={styles.title}>
        TENTA HEALTH CENTER
      </Text>

      <Text style={styles.subtitle}>
        {department}
      </Text>

      {button("Change Department", () => {
        setDepartment("");
        setScreen("home");
        setSelected(null);
        setHistoryPatient(null);
        setSearch("");
        setInboxSearch("");
        setResultSearch("");
      })}

      {button("Home", () => setScreen("home"))}

      {department === "Card Room" &&
        button(
          "Patient Registration",
          () => setScreen("register")
        )}

      {department !== "Management" &&
        button("Search Patient", () => {
          setSearch("");
          setScreen("patients");
        })}

      {department !== "Management" &&
        department !== "Card Room" &&
        button(
          "Incoming Orders (" +
            incomingOrders.length + ")",
          () => {
            setInboxSearch("");
            setScreen("inbox");
          }
        )}

      {department !== "Management" &&
        department !== "Card Room" &&
        button("Returned Results", () => {
          setResultSearch("");
          setScreen("returned");
        })}

      {department === "Management" &&
        button(
          "All Order History",
          () => setScreen("history")
        )}

      {department === "Management" &&
        screen === "home" && (
          <View style={styles.card}>
            {heading("System Summary")}

            <Text>
              Total Patients: {
                Object.keys(patients).length
              }
            </Text>

            <Text>
              Total Orders: {orderList.length}
            </Text>

            <Text>
              Pending Orders: {
                orderList.filter(pending).length
              }
            </Text>

            <Text>
              Completed Orders: {
                orderList.filter(completed).length
              }
            </Text>
          </View>
        )}

      {screen === "register" && (
        <View style={styles.card}>
          {heading("New Patient Registration")}

          {input("Full Name", name, setName)}
          {input("Card Number", card, setCard)}
          {input("Age", age, setAge)}

          {heading("Sex")}

          {selectItem(
            "Male",
            sex === "Male",
            () => setSex("Male")
          )}

          {selectItem(
            "Female",
            sex === "Female",
            () => setSex("Female")
          )}

          {button(
            busy ? "Saving..." : "Save Patient",
            savePatient
          )}
        </View>
      )}

      {screen === "patients" && (
        <View>
          {heading("Search Patient")}

          {input(
            "Patient Card Number or Name",
            search,
            setSearch
          )}

          {patientList.map(patient => (
            <View
              key={patient.id}
              style={styles.card}
            >
              {heading(patient.name)}

              <Text>Card: {patient.card}</Text>
              <Text>Age: {patient.age}</Text>
              <Text>Sex: {patient.sex}</Text>

              {button("Patient History", () => {
                setHistoryPatient(patient);
                setScreen("patientHistory");
              })}

              {department !== "Card Room" &&
                button("Send New Order", () => {
                  setSelected(patient);
                  setTarget("");
                  setSelectedItems([]);
                  setDiagnosis("");
                  setDetails("");
                  setScreen("order");
                })}
            </View>
          ))}

          {patientList.length === 0 &&
            notice("Patient not found")}
        </View>
      )}

      {screen === "patientHistory" &&
        historyPatient && (
          <View>
            <View style={styles.card}>
              {heading("Patient Information")}

              <Text>
                Name: {historyPatient.name}
              </Text>

              <Text>
                Card: {historyPatient.card}
              </Text>

              <Text>
                Age: {historyPatient.age}
              </Text>

              <Text>
                Sex: {historyPatient.sex}
              </Text>
            </View>

            {heading("Patient Order History")}

            {patientHistory.map(order => (
              <View
                style={styles.card}
                key={order.id}
              >
                {heading(
                  order.from + " → " + order.target
                )}

                <Text>
                  Date: {
                    order.createdAt
                      ? new Date(
                          order.createdAt
                        ).toLocaleString()
                      : ""
                  }
                </Text>

                <Text>
                  Diagnosis: {
                    order.diagnosis || ""
                  }
                </Text>

                {getItems(order).map(item => (
                  <View
                    style={styles.resultBox}
                    key={item.key}
                  >
                    {heading(item.name)}
                    <Text>Status: {item.status}</Text>
                    <Text>
                      Result: {
                        item.result || "Not returned"
                      }
                    </Text>
                  </View>
                ))}
              </View>
            ))}

            {patientHistory.length === 0 &&
              notice("No order history")}

            {button("Back", () =>
              setScreen("patients")
            )}
          </View>
        )}

      {screen === "order" && selected && (
        <View style={styles.card}>
          {heading("Patient Information")}

          <Text>Name: {selected.name}</Text>
          <Text>Card: {selected.card}</Text>
          <Text>Age: {selected.age}</Text>
          <Text>Sex: {selected.sex}</Text>

          {input(
            "Clinical Diagnosis",
            diagnosis,
            setDiagnosis
          )}

          {input(
            "Additional Instructions",
            details,
            setDetails
          )}

          {heading("Select Destination")}

          {availableTargets.map(d =>
            selectItem(
              d,
              target === d,
              () => {
                setTarget(d);
                setSelectedItems([]);
              }
            )
          )}

          {target !== "" && (
            <View>
              {heading(target + " Services")}

              {(ITEMS[target] || [
                "Other Service"
              ]).map(item =>
                selectItem(
                  item,
                  selectedItems.includes(item),
                  () => {
                    setSelectedItems(old =>
                      old.includes(item)
                        ? old.filter(x => x !== item)
                        : [...old, item]
                    );
                  }
                )
              )}

              {heading(
                "Selected Services: " +
                  selectedItems.length
              )}

              {selectedItems.map(item => (
                <Text key={item}>✓ {item}</Text>
              ))}

              {button(
                busy ? "Sending..." : "Send Order",
                sendOrder
              )}
            </View>
          )}
        </View>
      )}

      {screen === "inbox" && (
        <View>
          {heading("Incoming Patient Orders")}

          {input(
            "Enter Patient Card Number",
            inboxSearch,
            setInboxSearch
          )}

          {visibleIncoming.map(order => (
            <View
              style={styles.card}
              key={order.id}
            >
              {heading(order.patientName)}

              <Text>Card: {order.card}</Text>
              <Text>Age: {order.age}</Text>
              <Text>Sex: {order.sex}</Text>
              <Text>From: {order.from}</Text>

              <Text>
                Diagnosis: {
                  order.diagnosis || ""
                }
              </Text>

              <Text>
                Instructions: {
                  order.details || ""
                }
              </Text>

              {getItems(order)
                .filter(
                  item =>
                    item.status !== "Completed"
                )
                .map(item => {
                  const resultKey =
                    order.id + "_" + item.key;

                  return (
                    <View
                      style={styles.resultBox}
                      key={item.key}
                    >
                      {heading(item.name)}

                      <Text>Status: Pending</Text>

                      <TextInput
                        style={styles.input}
                        placeholder="Enter Result or Response"
                        multiline
                        value={
                          results[resultKey] || ""
                        }
                        onChangeText={value =>
                          setResults(old => ({
                            ...old,
                            [resultKey]: value
                          }))
                        }
                      />

                      {button(
                        busy
                          ? "Saving..."
                          : "Save and Send Result",
                        () => saveResult(order, item)
                      )}
                    </View>
                  );
                })}
            </View>
          ))}

          {visibleIncoming.length === 0 &&
            notice("No incoming orders found")}
        </View>
      )}

      {screen === "returned" && (
        <View>
          {heading("Returned Results")}

          {input(
            "Enter Patient Card Number",
            resultSearch,
            setResultSearch
          )}

          {visibleReturned.map(order => (
            <View
              style={styles.card}
              key={order.id}
            >
              {heading(order.patientName)}

              <Text>Card: {order.card}</Text>
              <Text>From: {order.from}</Text>
              <Text>Department: {order.target}</Text>

              {getItems(order)
                .filter(
                  item =>
                    item.status === "Completed"
                )
                .map(item => (
                  <View
                    style={styles.resultBox}
                    key={item.key}
                  >
                    {heading(item.name)}
                    <Text>Result: {item.result}</Text>
                    <Text>Status: Completed</Text>
                  </View>
                ))}
            </View>
          ))}

          {visibleReturned.length === 0 &&
            notice("No returned results found")}
        </View>
      )}

      {screen === "history" && (
        <View>
          {heading("All Order History")}

          {orderList.map(order => (
            <View
              style={styles.card}
              key={order.id}
            >
              {heading(order.patientName)}

              <Text>Card: {order.card}</Text>
              <Text>From: {order.from}</Text>
              <Text>To: {order.target}</Text>
              <Text>Status: {order.status}</Text>

              <Text>
                Date: {
                  order.createdAt
                    ? new Date(
                        order.createdAt
                      ).toLocaleString()
                    : ""
                }
              </Text>

              {getItems(order).map(item => (
                <View
                  style={styles.resultBox}
                  key={item.key}
                >
                  {heading(item.name)}
                  <Text>Status: {item.status}</Text>
                  <Text>
                    Result: {
                      item.result || "Not returned"
                    }
                  </Text>
                </View>
              ))}
            </View>
          ))}

          {orderList.length === 0 &&
            notice("No order history")}
        </View>
      )}

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F6FA",
    padding: 14
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },

  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#0756A8",
    textAlign: "center",
    marginVertical: 12
  },

  subtitle: {
    textAlign: "center",
    fontSize: 18,
    marginBottom: 15
  },

  button: {
    backgroundColor: "#0756A8",
    padding: 14,
    borderRadius: 8,
    marginVertical: 5
  },

  buttonText: {
    color: "white",
    textAlign: "center",
    fontSize: 17,
    fontWeight: "bold"
  },

  card: {
    backgroundColor: "white",
    padding: 14,
    borderRadius: 10,
    marginVertical: 6
  },

  heading: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8,
    marginTop: 5
  },

  input: {
    backgroundColor: "#F1F1F1",
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 7,
    padding: 10,
    marginVertical: 5
  },

  test: {
    padding: 12,
    backgroundColor: "#EEEEEE",
    marginVertical: 3,
    borderRadius: 5
  },

  selected: {
    backgroundColor: "#A8D4FF",
    borderWidth: 1,
    borderColor: "#0756A8"
  },

  resultBox: {
    backgroundColor: "#F2F6FA",
    padding: 10,
    marginVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#D5E2EF"
  },

  notice: {
    textAlign: "center",
    padding: 20,
    color: "#555555"
  }
});
