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
  const [target, setTarget] = useState("");
  const [item, setItem] = useState("");
  const [diagnosis, setDiagnosis] = useState("");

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

      Alert.alert("ተመዝግቧል", "የታካሚው መረጃ ተቀምጧል");
      setScreen("home");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const sendOrder = async () => {
    if (!selected || !target || !item) {
      Alert.alert(
        "ስህተት",
        "ታካሚ፣ መድረሻ ክፍልና የትዕዛዝ አይነት ይምረጡ"
      );
      return;
    }

    try {
      const orderRef = push(
        ref(database, ROOT + "/orders")
      );

      await set(orderRef, {
        patientId: selected.id,
        patientName: selected.name,
        card: selected.card,
        age: selected.age || "",
        sex: selected.sex || "",
        from: department,
        target,
        item,
        diagnosis,
        status: "Pending",
        result: "",
        createdAt: Date.now(),
        createdBy: user.uid
      });

      setItem("");
      setTarget("");
      setDiagnosis("");
      setSelected(null);

      Alert.alert("ተልኳል", "ትዕዛዙ ወደ " + target + " ተልኳል");
      setScreen("home");
    } catch (error) {
      Alert.alert("ስህተት", error.message);
    }
  };

  const saveResult = async id => {
    const value = (results[id] || "").trim();

    if (!value) {
      Alert.alert("ስህተት", "ውጤት ወይም ምላሽ ያስገቡ");
      return;
    }

    try {
      await update(
        ref(database, ROOT + "/orders/" + id),
        {
          result: value,
          status: "Completed",
          completedAt: Date.now(),
          completedBy: user.uid
        }
      );

      setResults(old => ({
        ...old,
        [id]: ""
      }));

      Alert.alert("ተሳክቷል", "ምላሹ ተቀምጦ ወደ ላከው ክፍል ተመልሷል");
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
        <Text style={styles.title}>
          TENTA HEALTH CENTER
        </Text>

        <Text style={styles.subtitle}>
          DIGITAL SYSTEM
        </Text>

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
    o.target === department &&
    o.status === "Pending"
  );

  const returnedOrders = orderList.filter(o =>
    o.from === department &&
    o.status === "Completed"
  );

  const availableTargets = DEPARTMENTS.filter(d =>
    d !== department &&
    d !== "Card Room" &&
    d !== "Management"
  );

  const targetItems = ITEMS[target] || ["Other Service"];

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>{department}</Text>

      {button("ክፍል ቀይር", () => {
        setDepartment("");
        setScreen("home");
        setSelected(null);
      })}

      {button("ዋና ገጽ", () => setScreen("home"))}

      {department === "Card Room" &&
        button("የታካሚ ምዝገባ", () => setScreen("register"))}

      {department !== "Management" &&
        department !== "Card Room" &&
        button("ታካሚ ፈልግ / ትዕዛዝ ላክ", () => {
          setSearch("");
          setScreen("patients");
        })}

      {department === "Card Room" &&
        button("የታካሚ ዝርዝር", () => {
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
          <Text>ጠቅላላ ታካሚዎች፡ {patientList.length}</Text>
          <Text>ጠቅላላ ትዕዛዞች፡ {orderList.length}</Text>
          <Text>
            ያልተጠናቀቁ፡ {
              orderList.filter(o => o.status === "Pending").length
            }
          </Text>
          <Text>
            የተጠናቀቁ፡ {
              orderList.filter(o => o.status === "Completed").length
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
          {input("ስም ወይም ካርድ ቁጥር ፈልግ", search, setSearch)}

          {patientList.map(p => (
            <TouchableOpacity
              key={p.id}
              style={styles.card}
              onPress={() => {
                if (department === "Card Room") {
                  Alert.alert(
                    "የታካሚ መረጃ",
                    "ስም፡ " + p.name +
                    "\nካርድ፡ " + p.card +
                    "\nዕድሜ፡ " + (p.age || "") +
                    "\nፆታ፡ " + (p.sex || "")
                  );
                } else {
                  setSelected(p);
                  setTarget("");
                  setItem("");
                  setScreen("order");
                }
              }}
            >
              <Text style={styles.heading}>{p.name}</Text>
              <Text>ካርድ፡ {p.card}</Text>
              <Text>ዕድሜ፡ {p.age}</Text>
              <Text>ፆታ፡ {p.sex}</Text>
            </TouchableOpacity>
          ))}

          {patientList.length === 0 && (
            <Text style={styles.notice}>ታካሚ አልተገኘም</Text>
          )}
        </View>
      )}

      {screen === "order" && selected && (
        <View style={styles.card}>
          <Text style={styles.heading}>የታካሚ መረጃ</Text>
          <Text>ስም፡ {selected.name}</Text>
          <Text>ካርድ፡ {selected.card}</Text>

          {input("Clinical Diagnosis", diagnosis, setDiagnosis)}

          <Text style={styles.heading}>መድረሻ ክፍል ይምረጡ</Text>

          {availableTargets.map(d =>
            selectItem(d, target, () => {
              setTarget(d);
              setItem("");
            })
          )}

          {target !== "" && (
            <View>
              <Text style={styles.heading}>
                {target} - የትዕዛዝ አይነት
              </Text>

              {targetItems.map(t =>
                selectItem(t, item, () => setItem(t))
              )}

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
              <Text>የትዕዛዝ አይነት፡ {o.item}</Text>
              <Text>የላከው ክፍል፡ {o.from}</Text>
              <Text>ምርመራ / ምክንያት፡ {o.diagnosis}</Text>
              <Text>ሁኔታ፡ በመጠባበቅ ላይ</Text>

              {input(
                "የሥራ ውጤት / ምላሽ",
                results[o.id] || "",
                v => setResults(old => ({
                  ...old,
                  [o.id]: v
                }))
              )}

              {button("ሥራውን አጠናቅቅና መልስ", () =>
                saveResult(o.id)
              )}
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
          <Text style={styles.heading}>የተመለሱ ውጤቶች</Text>

          {returnedOrders.map(o => (
            <View style={styles.card} key={o.id}>
              <Text style={styles.heading}>{o.patientName}</Text>
              <Text>ካርድ፡ {o.card}</Text>
              <Text>የትዕዛዝ አይነት፡ {o.item}</Text>
              <Text>ወደ የተላከው፡ {o.target}</Text>
              <Text>ውጤት፡ {o.result}</Text>
              <Text>ሁኔታ፡ ተጠናቋል</Text>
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
              <Text>የትዕዛዝ አይነት፡ {o.item}</Text>
              <Text>ምክንያት፡ {o.diagnosis}</Text>
              <Text>ሁኔታ፡ {o.status}</Text>
              <Text>ውጤት፡ {o.result || "ገና አልተመለሰም"}</Text>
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
  notice: {
    textAlign: "center",
    padding: 20,
    color: "#555555"
  }
});
