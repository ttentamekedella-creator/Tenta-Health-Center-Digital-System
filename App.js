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
  "TB Clinic", "Management"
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
    "Minor Surgery", "Wound Care", "Suturing",
    "Other Procedure"
  ],
  OPD: ["Medical Consultation", "Follow-up"],
  MCH: ["MCH Service", "Other MCH Service"],
  ANC: ["ANC Visit", "ANC Follow-up"],
  PNC: ["PNC Visit", "PNC Follow-up"],
  "Family Planning": [
    "Family Planning Service", "Counseling"
  ],
  Emergency: ["Emergency Service", "Other Emergency"],
  Nutrition: ["Nutrition Assessment", "Nutrition Service"],
  "TB Clinic": ["TB Follow-up", "TB Investigation"]
};

// አዲስና አሮጌ የትዕዛዝ መረጃዎችን ይደግፋል
const getOrderItems = order => {
  if (order && order.items) {
    return Object.entries(order.items).map(([key, value]) => ({
      key,
      name: value.name || "Service",
      status: value.status || "Pending",
      result: value.result || ""
    }));
  }

  if (order) {
    return [{
      key: "legacy",
      name: order.item || "Service",
      status: order.status || "Pending",
      result: order.result || ""
    }];
  }

  return [];
};

const isOrderPending = order =>
  getOrderItems(order).some(item => item.status !== "Completed");

const isOrderCompleted = order => {
  const items = getOrderItems(order);
  return items.length > 0 &&
    items.every(item => item.status === "Completed");
};

export default function App() {
  const [user, setUser] = useState(null);
  const [department, setDepartment] = useState("");

  const [patients, setPatients] = useState({});
  const [orders, setOrders] = useState({});
  const [results, setResults] = useState({});

  const [screen, setScreen] = useState("home");

  const [name, setName] = useState("");
  const [card, setCard] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState(null);
  const [historyPatient, setHistoryPatient] = useState(null);

  const [target, setTarget] = useState("");
  const [selectedItems, setSelectedItems] = useState([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [details, setDetails] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, u => {
      if (u) {
        setUser(u);
      } else {
        signInAnonymously(auth).catch(error => {
          Alert.alert("Firebase Authentication", error.message);
        });
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const offPatients = onValue(
      ref(database, ROOT + "/patients"),
      snap => setPatients(snap.val() || {}),
      error => Alert.alert("Patients Error", error.message)
    );

    const offOrders = onValue(
      ref(database, ROOT + "/orders"),
      snap => setOrders(snap.val() || {}),
      error => Alert.alert("Orders Error", error.message)
    );

    return () => {
      offPatients();
      offOrders();
    };
  }, [user]);

  const savePatient = async () => {
    if (!name.trim() || !card.trim()) {
      Alert.alert("ስህተት", "ስምና የካርድ ቁጥር ያስገቡ");
      return;
    }

    const existing = Object.values(patients).some(
      p => (p.card || "").trim().toLowerCase() ===
        card.trim().toLowerCase()
    );

    if (existing) {
      Alert.alert("ማስጠንቀቂያ", "ይህ የካርድ ቁጥር አስቀድሞ ተመዝግቧል");
      return;
    }

    try {
      const patientRef = push(ref(database, ROOT + "/patients"));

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

      Alert.alert("ተመዝግቧል", "የታካሚው መረጃ ተቀምጧል");
      setScreen("home");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const sendOrder = async () => {
    if (!selected || !target || selectedItems.length === 0) {
      Alert.alert(
        "ስህተት",
        "ታካሚ፣ መድረሻ ክፍልና ቢያንስ አንድ የትዕዛዝ አይነት ይምረጡ"
      );
      return;
    }

    try {
      const orderRef = push(ref(database, ROOT + "/orders"));

      const itemMap = {};

      selectedItems.forEach((value, index) => {
        itemMap["test_" + index] = {
          name: value,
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
        target,
        item: selectedItems.join(", "),
        items: itemMap,
        diagnosis,
        details,
        status: "Pending",
        result: "",
        createdAt: Date.now(),
        createdBy: user.uid
      });

      const destination = target;

      setSelectedItems([]);
      setTarget("");
      setDiagnosis("");
      setDetails("");
      setSelected(null);

      Alert.alert(
        "ተልኳል",
        "የታካሚው ትዕዛዝ ወደ " + destination + " ተልኳል"
      );

      setScreen("home");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const toggleItem = value => {
    setSelectedItems(old =>
      old.includes(value)
        ? old.filter(x => x !== value)
        : [...old, value]
    );
  };

  // እያንዳንዱን ምርመራ ለየብቻ ውጤት ያስቀምጣል
  const saveResult = async (order, itemKey) => {
    const resultKey = order.id + "_" + itemKey;
    const value = (results[resultKey] || "").trim();

    if (!value) {
      Alert.alert("ስህተት", "ውጤት ወይም ምላሽ ያስገቡ");
      return;
    }

    try {
      const allItems = getOrderItems(order);

      const updatedItems = allItems.map(item => ({
        ...item,
        status: item.key === itemKey ? "Completed" : item.status,
        result: item.key === itemKey ? value : item.result
      }));

      const allDone = updatedItems.every(
        item => item.status === "Completed"
      );

      const summary = updatedItems
        .filter(item => item.result)
        .map(item => item.name + ": " + item.result)
        .join(" | ");

      const patch = {};

      patch["items/" + itemKey + "/name"] =
        allItems.find(x => x.key === itemKey)?.name || "Service";

      patch["items/" + itemKey + "/result"] = value;
      patch["items/" + itemKey + "/status"] = "Completed";

      patch["status"] = allDone ? "Completed" : "Pending";
      patch["result"] = summary;
      patch["lastUpdatedAt"] = Date.now();
      patch["lastUpdatedBy"] = user.uid;

      if (allDone) {
        patch["completedAt"] = Date.now();
        patch["completedBy"] = user.uid;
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
        "ተሳክቷል",
        allDone
          ? "ሁሉም ምርመራዎች ተጠናቀው ወደ " + order.from + " ተመልሰዋል"
          : "ውጤቱ ተቀምጧል። የቀሩት ምርመራዎች እስኪጠናቀቁ ይጠብቁ"
      );
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const button = (title, action) => (
    <TouchableOpacity
      style={styles.button}
      onPress={action}
    >
      <Text style={styles.buttonText}>{title}</Text>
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

  const selectItem = (value, selectedValue, action) => (
    <TouchableOpacity
      key={value}
      style={[
        styles.test,
        selectedValue === value && styles.selected
      ]}
      onPress={action}
    >
      <Text>{value}</Text>
    </TouchableOpacity>
  );

  if (!user) {
    return (
      <View style={styles.center}>
        <Text>እየጫነ ነው...</Text>
      </View>
    );
  }

  if (!department) {
    return (
      <ScrollView style={styles.container}>
        <Text style={styles.title}>TENTA HEALTH CENTER</Text>
        <Text style={styles.subtitle}>DIGITAL SYSTEM</Text>

        {DEPARTMENTS.map(d => (
          <View key={d}>
            {button(d, () => {
              setDepartment(d);
              setScreen("home");
            })}
          </View>
        ))}
      </ScrollView>
    );
  }

  const patientList = Object.entries(patients)
    .map(([id, p]) => ({ id, ...p }))
    .filter(p =>
      (p.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (p.card || "").toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const orderList = Object.entries(orders)
    .map(([id, o]) => ({ id, ...o }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const pendingOrders = orderList.filter(o =>
    o.target === department && isOrderPending(o)
  );

  const returnedOrders = orderList.filter(o =>
    o.from === department &&
    getOrderItems(o).some(item => item.status === "Completed")
  );

  const availableTargets = DEPARTMENTS.filter(d =>
    d !== department &&
    d !== "Card Room" &&
    d !== "Management"
  );

  const targetItems = ITEMS[target] || ["Other Service"];

  const patientHistoryOrders = historyPatient
    ? orderList.filter(o =>
        (o.card || "").trim().toLowerCase() ===
        (historyPatient.card || "").trim().toLowerCase()
      )
    : [];

  const selectedPatientOrders = historyPatient
    ? patientHistoryOrders
    : [];

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>{department}</Text>

      {button("ክፍል ቀይር", () => {
        setDepartment("");
        setScreen("home");
        setSelected(null);
        setHistoryPatient(null);
      })}

      {button("ዋና ገጽ", () => setScreen("home"))}

      {department === "Card Room" &&
        button("የታካሚ ምዝገባ", () => setScreen("register"))}

      {department !== "Management" &&
        button("ታካሚ ፈልግ / የታካሚ ታሪክ", () => {
          setSearch("");
          setScreen("patients");
        })}

      {department !== "Management" &&
        department !== "Card Room" &&
        button("ትዕዛዝ ላክ", () => {
          setSearch("");
          setScreen("patients");
        })}

      {department !== "Card Room" &&
        department !== "Management" &&
        button(
          "የገቡ ትዕዛዞች (" + pendingOrders.length + ")",
          () => setScreen("inbox")
        )}

      {department !== "Card Room" &&
        department !== "Management" &&
        button("የተመለሱ ውጤቶች", () => setScreen("returned"))}

      {department === "Management" &&
        button("የትዕዛዝ ታሪክ", () => setScreen("history"))}

      {department === "Management" && (
        <View style={styles.card}>
          <Text style={styles.heading}>የስርዓቱ ማጠቃለያ</Text>
          <Text>ጠቅላላ ታካሚዎች፡ {Object.keys(patients).length}</Text>
          <Text>ጠቅላላ ትዕዛዞች፡ {orderList.length}</Text>
          <Text>
            ያልተጠናቀቁ ትዕዛዞች፡ {
              orderList.filter(isOrderPending).length
            }
          </Text>
          <Text>
            የተጠናቀቁ ትዕዛዞች፡ {
              orderList.filter(isOrderCompleted).length
            }
          </Text>
        </View>
      )}

      {screen === "register" && (
        <View style={styles.card}>
          <Text style={styles.heading}>አዲስ ታካሚ መመዝገቢያ</Text>
          {input("ሙሉ ስም", name, setName)}
          {input("የካርድ ቁጥር", card, setCard)}
          {input("ዕድሜ", age, setAge)}
          {input("ፆታ", sex, setSex)}
          {button("አስቀምጥ", savePatient)}
        </View>
      )}

      {screen === "patients" && (
        <View>
          <Text style={styles.heading}>ታካሚ በካርድ ቁጥር ፈልግ</Text>

          {input(
            "የታካሚ ካርድ ቁጥር ወይም ስም",
            search,
            setSearch
          )}

          {patientList.map(p => (
            <View key={p.id} style={styles.card}>
              <Text style={styles.heading}>{p.name}</Text>
              <Text>ካርድ፡ {p.card}</Text>
              <Text>ዕድሜ፡ {p.age}</Text>
              <Text>ፆታ፡ {p.sex}</Text>

              {button("የዚህን ታካሚ ታሪክ ተመልከት", () => {
                setHistoryPatient(p);
                setScreen("patientHistory");
              })}

              {department !== "Card Room" &&
                button("አዲስ ትዕዛዝ ላክ", () => {
                  setSelected(p);
                  setTarget("");
                  setSelectedItems([]);
                  setDiagnosis("");
                  setDetails("");
                  setScreen("order");
                })}
            </View>
          ))}

          {patientList.length === 0 && (
            <Text style={styles.notice}>ታካሚ አልተገኘም</Text>
          )}
        </View>
      )}

      {screen === "patientHistory" && historyPatient && (
        <View>
          <View style={styles.card}>
            <Text style={styles.heading}>የታካሚ መረጃ</Text>
            <Text>ስም፡ {historyPatient.name}</Text>
            <Text>ካርድ ቁጥር፡ {historyPatient.card}</Text>
            <Text>ዕድሜ፡ {historyPatient.age}</Text>
            <Text>ፆታ፡ {historyPatient.sex}</Text>
          </View>

          <Text style={styles.heading}>
            የታካሚው ሁሉም የትዕዛዝና የምርመራ ታሪክ
          </Text>

          {selectedPatientOrders.map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>
                ከ፡ {o.from} ወደ፡ {o.target}
              </Text>
              <Text>የተላከበት ቀን፡ {
                o.createdAt
                  ? new Date(o.createdAt).toLocaleString()
                  : ""
              }</Text>
              <Text>ምክንያት፡ {o.diagnosis || ""}</Text>

              {getOrderItems(o).map(item => (
                <View style={styles.resultBox} key={item.key}>
                  <Text style={styles.heading}>{item.name}</Text>
                  <Text>
                    ሁኔታ፡ {
                      item.status === "Completed"
                        ? "ተጠናቋል"
                        : "በመጠባበቅ ላይ"
                    }
                  </Text>
                  <Text>
                    ውጤት፡ {item.result || "ገና አልተመለሰም"}
                  </Text>
                </View>
              ))}
            </View>
          ))}

          {selectedPatientOrders.length === 0 && (
            <Text style={styles.notice}>
              ለዚህ ታካሚ የተመዘገበ ትዕዛዝ የለም
            </Text>
          )}

          {button("ወደ ታካሚ ዝርዝር ተመለስ", () =>
            setScreen("patients")
          )}
        </View>
      )}

      {screen === "order" && selected && (
        <View style={styles.card}>
          <Text style={styles.heading}>የታካሚ መረጃ</Text>
          <Text>ስም፡ {selected.name}</Text>
          <Text>ካርድ፡ {selected.card}</Text>
          <Text>ዕድሜ፡ {selected.age}</Text>
          <Text>ፆታ፡ {selected.sex}</Text>

          {input("Clinical Diagnosis", diagnosis, setDiagnosis)}
          {input("ተጨማሪ መረጃ / መመሪያ", details, setDetails)}

          <Text style={styles.heading}>መድረሻ ክፍል ይምረጡ</Text>

          {availableTargets.map(d =>
            selectItem(d, target, () => {
              setTarget(d);
              setSelectedItems([]);
            })
          )}

          {target !== "" && (
            <View>
              <Text style={styles.heading}>
                {target} - የትዕዛዝ አይነቶች
              </Text>

              <Text style={styles.notice}>
                አንድ ወይም ከዚያ በላይ ምርመራዎችን ይምረጡ
              </Text>

              {targetItems.map(t => (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.test,
                    selectedItems.includes(t) && styles.selected
                  ]}
                  onPress={() => toggleItem(t)}
                >
                  <Text>
                    {selectedItems.includes(t) ? "☑ " : "☐ "}
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}

              <View style={styles.card}>
                <Text style={styles.heading}>
                  የተመረጡ ምርመራዎች፡ {selectedItems.length}
                </Text>
                {selectedItems.map(t => (
                  <Text key={t}>✓ {t}</Text>
                ))}
              </View>

              {button("ትዕዛዝ ላክ", sendOrder)}
            </View>
          )}
        </View>
      )}

      {screen === "inbox" && (
        <View>
          <Text style={styles.heading}>የተቀበሉ ትዕዛዞች</Text>

          {pendingOrders.map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>{o.patientName}</Text>
              <Text>ካርድ፡ {o.card}</Text>
              <Text>ዕድሜ፡ {o.age}</Text>
              <Text>ፆታ፡ {o.sex}</Text>
              <Text>የላከው ክፍል፡ {o.from}</Text>
              <Text>ምክንያት፡ {o.diagnosis || ""}</Text>
              <Text>ተጨማሪ መረጃ፡ {o.details || ""}</Text>

              <Text style={styles.heading}>
                የተላኩ ምርመራዎች
              </Text>

              {getOrderItems(o)
                .filter(item => item.status !== "Completed")
                .map(item => {
                  const resultKey = o.id + "_" + item.key;

                  return (
                    <View style={styles.resultBox} key={item.key}>
                      <Text style={styles.heading}>{item.name}</Text>
                      <Text>ሁኔታ፡ በመጠባበቅ ላይ</Text>

                      <TextInput
                        style={styles.input}
                        placeholder="የዚህን ምርመራ ውጤት ያስገቡ"
                        value={results[resultKey] || ""}
                        onChangeText={v =>
                          setResults(old => ({
                            ...old,
                            [resultKey]: v
                          }))
                        }
                        multiline
                      />

                      {button("ውጤቱን አስቀምጥና መልስ", () =>
                        saveResult(o, item.key)
                      )}
                    </View>
                  );
                })}
            </View>
          ))}

          {pendingOrders.length === 0 && (
            <Text style={styles.notice}>
              አዲስ የገባ ትዕዛዝ የለም
            </Text>
          )}
        </View>
      )}

      {screen === "returned" && (
        <View>
          <Text style={styles.heading}>ወደ ክፍሉ የተመለሱ ውጤቶች</Text>

          {returnedOrders.map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>{o.patientName}</Text>
              <Text>ካርድ፡ {o.card}</Text>
              <Text>የላከው ክፍል፡ {o.from}</Text>
              <Text>ወደ ተላከበት ክፍል፡ {o.target}</Text>

              {getOrderItems(o)
                .filter(item => item.status === "Completed")
                .map(item => (
                  <View style={styles.resultBox} key={item.key}>
                    <Text style={styles.heading}>{item.name}</Text>
                    <Text>ውጤት፡ {item.result}</Text>
                    <Text>ሁኔታ፡ ተጠናቋል</Text>
                  </View>
                ))}
            </View>
          ))}

          {returnedOrders.length === 0 && (
            <Text style={styles.notice}>
              የተመለሰ ውጤት የለም
            </Text>
          )}
        </View>
      )}

      {screen === "history" && (
        <View>
          <Text style={styles.heading}>የሁሉም ትዕዛዞች ታሪክ</Text>

          {orderList.map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>{o.patientName}</Text>
              <Text>ካርድ፡ {o.card}</Text>
              <Text>ከ፡ {o.from}</Text>
              <Text>ወደ፡ {o.target}</Text>
              <Text>ምክንያት፡ {o.diagnosis || ""}</Text>

              {getOrderItems(o).map(item => (
                <View style={styles.resultBox} key={item.key}>
                  <Text style={styles.heading}>{item.name}</Text>
                  <Text>ሁኔታ፡ {item.status}</Text>
                  <Text>ውጤት፡ {item.result || "ገና አልተመለሰም"}</Text>
                </View>
              ))}
            </View>
          ))}

          {orderList.length === 0 && (
            <Text style={styles.notice}>የትዕዛዝ ታሪክ የለም</Text>
          )}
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
