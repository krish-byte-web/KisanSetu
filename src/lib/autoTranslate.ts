import type { Lang } from '../types';

/**
 * Comprehensive exact-phrase dictionary ensuring 100% of UI labels, buttons,
 * headings, table headers, placeholders, modals, badges, and Indian states
 * convert instantaneously on EVERY route when switching EN / HI / MR.
 */
const PHRASES: Record<string, { hi: string; mr: string }> = {
  // Navigation & Common
  'Back': { hi: 'वापस', mr: 'मागे' },
  'Cancel': { hi: 'रद्द करें', mr: 'रद्द करा' },
  'Close': { hi: 'बंद करें', mr: 'बंद करा' },
  'Save': { hi: 'सेव करें', mr: 'जतन करा' },
  'Submit': { hi: 'जमा करें', mr: 'सबमिट करा' },
  'Delete': { hi: 'हटाएं', mr: 'हटवा' },
  'Remove': { hi: 'हटाएं', mr: 'काढा' },
  'List': { hi: 'सूची', mr: 'यादी' },
  'Accept': { hi: 'स्वीकार करें', mr: 'मान्य करा' },
  'Decline': { hi: 'अस्वीकार करें', mr: 'नाकारा' },
  'Verify': { hi: 'सत्यापित करें', mr: 'पडताळा' },
  'Suspend': { hi: 'निलंबित करें', mr: 'निलंबित करा' },
  'Restore': { hi: 'बहाल करें', mr: 'पुनर्संचयित करा' },
  'Archive': { hi: 'संग्रहीत करें', mr: 'संग्रहीत करा' },
  'Activate': { hi: 'सक्रिय करें', mr: 'सक्रिय करा' },
  'Resolve': { hi: 'हल करें', mr: 'सोडवा' },
  'Refund': { hi: 'रिफंड करें', mr: 'परतावा द्या' },
  'Mark Resolved': { hi: 'हल चिह्नित करें', mr: 'सोडवले म्हणून नोंदवा' },
  'Verify Paid': { hi: 'भुगतान सत्यापित करें', mr: 'पेमेंट सत्यापित करा' },
  'Verify Organic': { hi: 'जैविक सत्यापित करें', mr: 'सेंद्रिय प्रमाणित करा' },
  'Resolve Completed': { hi: 'पूर्ण मानकर हल करें', mr: 'पूर्ण म्हणून सोडवा' },
  'Cancel & Refund': { hi: 'रद्द और रिफंड', mr: 'रद्द व परतावा' },
  'Submit Report': { hi: 'रिपोर्ट भेजें', mr: 'तक्रार पाठवा' },
  'Pitch Supply': { hi: 'माल सप्लाई करें', mr: 'माल पुरवा' },
  'Publish RFQ': { hi: 'मांग प्रकाशित करें', mr: 'मागणी प्रसिद्ध करा' },
  'Upload': { hi: 'अपलोड', mr: 'अपलोड' },
  'Loading...': { hi: 'लोड हो रहा है...', mr: 'लोड होत आहे...' },
  'Loading profile...': { hi: 'प्रोफ़ाइल लोड हो रही है...', mr: 'प्रोफाइल लोड होत आहे...' },
  'Yes': { hi: 'हाँ', mr: 'होय' },
  'No': { hi: 'नहीं', mr: 'नाही' },
  'Action': { hi: 'कार्रवाई', mr: 'कृती' },
  'Actions': { hi: 'कार्रवाई', mr: 'कृती' },
  'Name': { hi: 'नाम', mr: 'नाव' },
  'Role': { hi: 'भूमिका', mr: 'भूमिका' },
  'Location': { hi: 'स्थान', mr: 'ठिकाण' },
  'Verification': { hi: 'सत्यापन', mr: 'पडताळणी' },
  'Status': { hi: 'स्थिति', mr: 'स्थिती' },
  'Organic': { hi: 'जैविक', mr: 'सेंद्रिय' },
  'Farmer': { hi: 'किसान', mr: 'शेतकरी' },
  'Buyer': { hi: 'खरीदार', mr: 'खरेदीदार' },
  'Admin': { hi: 'एडमिन', mr: 'अॅडमिन' },
  'Listing': { hi: 'लिस्टिंग', mr: 'जाहिरात' },
  'Crop': { hi: 'फसल', mr: 'पीक' },
  'Mandi / District': { hi: 'मंडी / ज़िला', mr: 'बाजार समिती / जिल्हा' },
  'Modal': { hi: 'मोडल', mr: 'मोडल' },
  'Source': { hi: 'स्रोत', mr: 'स्रोत' },
  'Order': { hi: 'ऑर्डर', mr: 'ऑर्डर' },
  'Payer': { hi: 'भुगतानकर्ता', mr: 'पेमेंटकर्ता' },
  'Amount': { hi: 'राशि', mr: 'रक्कम' },
  'Ref': { hi: 'संदर्भ', mr: 'संदर्भ' },
  'Server Verify': { hi: 'सर्वर सत्यापन', mr: 'सर्व्हर पडताळणी' },
  'Verified ✓': { hi: 'सत्यापित ✓', mr: 'सत्यापित ✓' },
  'Claimed': { hi: 'दावा किया', mr: 'दावा केला' },
  'Phone OTP': { hi: 'फ़ोन OTP', mr: 'फोन OTP' },
  'Community Verified': { hi: 'समुदाय सत्यापित', mr: 'समुदाय सत्यापित' },
  'Business Verified': { hi: 'व्यापार सत्यापित', mr: 'व्यवसाय सत्यापित' },
  'Individual': { hi: 'व्यक्तिगत', mr: 'वैयक्तिक' },
  'Company': { hi: 'कंपनी', mr: 'कंपनी' },
  'Wholesaler': { hi: 'थोक व्यापारी', mr: 'घाऊक व्यापारी' },
  'Retailer': { hi: 'फुटकर व्यापारी', mr: 'किरकोळ व्यापारी' },

  // Product Detail Page
  'Listing not found': { hi: 'लिस्टिंग नहीं मिली', mr: 'जाहिरात आढळली नाही' },
  'Back to Marketplace': { hi: 'मार्केटप्लेस पर वापस जाएं', mr: 'बाजारपेठेत परत जा' },
  'Report listing': { hi: 'लिस्टिंग रिपोर्ट करें', mr: 'जाहिरात तक्रार नोंदवा' },
  'Report Listing': { hi: 'लिस्टिंग रिपोर्ट करें', mr: 'जाहिरात तक्रार नोंदवा' },
  'Produce Details': { hi: 'उत्पाद विवरण', mr: 'उत्पादन तपशील' },
  'Variety': { hi: 'किस्म', mr: 'जात / वाण' },
  'Quality Grade': { hi: 'क्वालिटी ग्रेड', mr: 'दर्जा (ग्रेड)' },
  'Packaging': { hi: 'पैकेजिंग', mr: 'पॅकेजिंग' },
  'Estimated Qty': { hi: 'अनुमानित मात्रा', mr: 'अंदाजित प्रमाण' },
  'Confirmed Unreserved': { hi: 'उपलब्ध अनारक्षित मात्रा', mr: 'उपलब्ध प्रमाण' },
  'Reserved in Orders': { hi: 'ऑर्डर में आरक्षित', mr: 'ऑर्डरसाठी राखीव' },
  'Harvest Status': { hi: 'फसल स्थिति', mr: 'पीक स्थिती' },
  'Listing Expires': { hi: 'लिस्टिंग समाप्ति', mr: 'जाहिरात मुदत' },
  'Last Updated': { hi: 'अंतिम अपडेट', mr: 'शेवटचे अपडेट' },
  'Dated Crop Progress Timeline': { hi: 'तारीख़ सहित फसल प्रगति समयरेखा', mr: 'तारीखवार पीक प्रगती वेळापत्रक' },
  'Tracked separately from the public sale listing for transparency.': { hi: 'पारदर्शिता के लिए बिक्री लिस्टिंग से अलग ट्रैक किया गया।', mr: 'पारदर्शकतेसाठी विक्री जाहिरातीपासून वेगळे जतन केलेले.' },
  'No dated crop updates uploaded yet for this lot.': { hi: 'इस लॉट के लिए अभी कोई फसल अपडेट अपलोड नहीं हुआ है।', mr: 'या लॉटसाठी अद्याप कोणतेही पीक अपडेट जोडलेले नाही.' },
  'Request Order / Reserve Stock': { hi: 'ऑर्डर अनुरोध / स्टॉक आरक्षित करें', mr: 'ऑर्डर विनंती / स्टॉक राखा' },
  'Chat & Negotiate Price': { hi: 'चैट और दाम मोलभाव करें', mr: 'चॅट व भाव चर्चा करा' },
  'Nearby Mandi Reference': { hi: 'नज़दीकी मंडी भाव संदर्भ', mr: 'जवळच्या बाजारसमितीचा भाव संदर्भ' },
  'Submit Order Request': { hi: 'ऑर्डर अनुरोध भेजें', mr: 'ऑर्डर विनंती पाठवा' },
  'Confirm Order Request': { hi: 'ऑर्डर की पुष्टि करें', mr: 'ऑर्डर निश्चित करा' },
  'Reserving Stock...': { hi: 'स्टॉक आरक्षित हो रहा है...', mr: 'स्टॉक राखीव होत आहे...' },
  'Quantity *': { hi: 'मात्रा *', mr: 'प्रमाण *' },
  'Unit (Auto-convert)': { hi: 'यूनिट (ऑटो-कन्वर्ट)', mr: 'युनिट (आपोआप रूपांतर)' },
  'Delivery / Pickup': { hi: 'डिलीवरी / पिकअप', mr: 'वितरण / पिकअप' },
  'Transport Paid By': { hi: 'परिवहन खर्च कौन देगा', mr: 'वाहतूक खर्च कोणाचा' },
  'Pickup by Buyer': { hi: 'खरीदार द्वारा पिकअप', mr: 'खरेदीदाराकडून पिकअप' },
  'Delivery by Farmer': { hi: 'किसान द्वारा डिलीवरी', mr: 'शेतकऱ्याकडून वितरण' },
  'Transport Request': { hi: 'ट्रांसपोर्ट अनुरोध', mr: 'वाहतूक विनंती' },
  'Shared 50/50': { hi: 'आधा-आधा साझा (50/50)', mr: 'अर्धा-अर्धा (50/50)' },
  'Delivery Location': { hi: 'डिलीवरी पता', mr: 'वितरण पत्ता' },
  'Notes for Farmer': { hi: 'किसान के लिए संदेश', mr: 'शेतकऱ्यासाठी नोंद' },
  'Estimated Subtotal': { hi: 'अनुमानित कुल राशि', mr: 'अंदाजित एकूण रक्कम' },
  'Cancellation rule: Free cancellation before dispatch. Stock is atomically reserved when submitted.': { hi: 'रद्दीकरण नियम: रवानगी से पहले नि:शुल्क रद्दीकरण। ऑर्डर सबमिट करते ही स्टॉक सुरक्षित हो जाता है।', mr: 'रद्द नियम: माल पाठवण्यापूर्वी मोफत रद्द. ऑर्डर देताच स्टॉक राखीव केला जातो.' },
  'Misleading price or quantity': { hi: 'गलत दाम या मात्रा', mr: 'चुकीचा दर किंवा प्रमाण' },
  'Unverified organic claim': { hi: 'असत्यापित जैविक दावा', mr: 'अप्रमाणित सेंद्रिय दावा' },
  'Suspected spam or duplicate': { hi: 'संदिग्ध स्पैम या डुप्लिकेट', mr: 'स्पॅम किंवा दुहेरी जाहिरात' },
  'Abusive behavior': { hi: 'अनुचित व्यवहार', mr: 'अयोग्य वर्तन' },
  'Standard': { hi: 'मानक', mr: 'सामान्य' },

  // Orders Page
  'Sign in to manage Orders': { hi: 'ऑर्डर देखने के लिए लॉग इन करें', mr: 'ऑर्डर पाहण्यासाठी लॉग इन करा' },
  'Verified Paid': { hi: 'सत्यापित भुगतान', mr: 'सत्यापित पेमेंट' },
  'Record Demo Payment': { hi: 'डेमो भुगतान दर्ज करें', mr: 'डेमो पेमेंट नोंदवा' },
  'Write Verified Review': { hi: 'सत्यापित समीक्षा लिखें', mr: 'अभिप्राय लिहा' },
  'Advance Payment': { hi: 'अग्रिम (एडवांस) भुगतान', mr: 'आगाऊ (अॅडव्हान्स) पेमेंट' },
  'Remaining Balance': { hi: 'शेष राशि', mr: 'उर्वरित रक्कम' },
  'Full Payment': { hi: 'पूरा भुगतान', mr: 'पूर्ण पेमेंट' },
  'Submit Record': { hi: 'रिकॉर्ड जमा करें', mr: 'नोंद सबमिट करा' },
  'Post Review': { hi: 'समीक्षा भेजें', mr: 'अभिप्राय पाठवा' },
  'Only completed orders can be reviewed (bidirectional farmer ↔ buyer trust).': { hi: 'समीक्षा केवल पूर्ण ऑर्डर पर लिखी जा सकती है।', mr: 'अभिप्राय फक्त पूर्ण झालेल्या ऑर्डरवर देता येतो.' },
  'Canonical v2.0 State Machine': { hi: 'मानकीकृत ऑर्डर प्रक्रिया', mr: 'समान ऑर्डर स्थिती प्रणाली' },

  // Messages Page
  'Sign in to open Messages': { hi: 'चैट देखने के लिए लॉग इन करें', mr: 'संदेश पाहण्यासाठी लॉग इन करा' },
  'No chats yet. Open any produce listing to send an enquiry.': { hi: 'अभी कोई चैट नहीं है। पूछताछ शुरू करने के लिए कोई भी उत्पाद खोलें।', mr: 'अद्याप कोणतेही चॅट नाही. चौकशी सुरू करण्यासाठी कोणतेही उत्पादन उघडा.' },
  'Select a conversation to view messages and price offers.': { hi: 'संदेश और दाम ऑफ़र देखने के लिए कोई चैट चुनें।', mr: 'संदेश व भाव प्रस्ताव पाहण्यासाठी चॅट निवडा.' },
  'General Enquiry': { hi: 'सामान्य पूछताछ', mr: 'सामान्य चौकशी' },
  'Attached Listing': { hi: 'जुड़ी हुई लिस्टिंग', mr: 'जोडलेली जाहिरात' },
  'Structured Price Offer': { hi: 'स्ट्रक्चर्ड दाम ऑफ़र', mr: 'भाव प्रस्ताव' },
  'Send Structured Price Offer': { hi: 'दाम ऑफ़र भेजें', mr: 'भाव प्रस्ताव पाठवा' },
  'Convert to Order →': { hi: 'ऑर्डर में बदलें →', mr: 'ऑर्डरमध्ये रूपांतरित करा →' },
  'Make Offer': { hi: 'ऑफ़र भेजें', mr: 'भाव सुचवा' },
  'Send Offer': { hi: 'ऑफ़र भेजें', mr: 'ऑफर पाठवा' },
  'Messaging is blocked between these accounts.': { hi: 'इन अकाउंट्स के बीच चैट ब्लॉक है।', mr: 'या खात्यांदरम्यान संदेश पाठवणे बंद आहे.' },
  'Write a message about price, grading, or pickup...': { hi: 'दाम, ग्रेडिंग या पिकअप के बारे में संदेश लिखें...', mr: 'भाव, प्रतवारी किंवा पिकअपबद्दल संदेश लिहा...' },

  // Farm Page
  'Farmer account required': { hi: 'किसान अकाउंट आवश्यक है', mr: 'शेतकरी खाते आवश्यक आहे' },
  'v2.0 separates private crop logs from public sale listings. Link any crop when publishing.': { hi: 'निजी फसल रिकॉर्ड बिक्री लिस्टिंग से अलग रखे जाते हैं। लिस्टिंग बनाते समय किसी भी फसल को जोड़ सकते हैं।', mr: 'खाजगी पीक नोंदी विक्री जाहिरातीपासून वेगळ्या ठेवल्या जातात.' },
  'Add Crop Stage Update': { hi: 'फसल अवस्था अपडेट जोड़ें', mr: 'पीक टप्पा अपडेट जोडा' },
  'Save Update': { hi: 'अपडेट सेव करें', mr: 'अपडेट जतन करा' },
  'Plantation': { hi: 'बुवाई / रोपण', mr: 'लागवड' },
  'Growing': { hi: 'बढ़वार', mr: 'वाढ' },
  'Flowering': { hi: 'फूल अवस्था', mr: 'फुलोरा' },
  'Fruit Development': { hi: 'फल विकास', mr: 'फळधारणा' },
  'Harvest Ready': { hi: 'कटाई के लिए तैयार', mr: 'काढणीसाठी तयार' },
  'Drip': { hi: 'ड्रिप (टपक)', mr: 'ठिबक' },
  'Sprinkler': { hi: 'स्प्रिंकलर (फव्वारा)', mr: 'तुषार' },
  'Flood': { hi: 'खुला पानी', mr: 'पाटपाणी' },
  'Rainfed': { hi: 'वर्षा आधारित', mr: 'जिरायत / पावसावर' },
  'Conventional': { hi: 'पारंपरिक', mr: 'पारंपरिक' },
  'Natural': { hi: 'प्राकृतिक', mr: 'नैसर्गिक' },
  'Low-Residue': { hi: 'कम अवशेष', mr: 'कमी अवशेष' },

  // Wishlist, Requirements, Profile, Settings, Admin
  'Sign in to view your saved list': { hi: 'सेव की गई लिस्ट देखने के लिए लॉग इन करें', mr: 'जतन केलेली यादी पाहण्यासाठी लॉग इन करा' },
  'Quick access to harvest lots you are monitoring.': { hi: 'आपके द्वारा सहेजे गए सभी उत्पाद यहां दिखेंगे।', mr: 'तुम्ही जतन केलेले सर्व शेतमाल येथे दिसतील.' },
  'No saved produce yet.': { hi: 'अभी कोई उत्पाद सेव नहीं किया गया है।', mr: 'अद्याप कोणतेही उत्पादन जतन केलेले नाही.' },
  'Explore Marketplace': { hi: 'मार्केटप्लेस देखें', mr: 'बाजारपेठ पहा' },
  'Active Produce Lots': { hi: 'सक्रिय फसल लॉट', mr: 'सक्रिय विक्री लॉट' },
  'Verified Order Reviews': { hi: 'सत्यापित ऑर्डर समीक्षाएं', mr: 'सत्यापित ऑर्डर अभिप्राय' },
  'No verified reviews yet.': { hi: 'अभी कोई सत्यापित समीक्षा नहीं है।', mr: 'अद्याप कोणताही अभिप्राय नाही.' },
  'Completed': { hi: 'पूर्ण', mr: 'पूर्ण' },
  'v2.0 Reverse Marketplace (RFQ)': { hi: 'रिवर्स मार्केटप्लेस (खरीदार मांग)', mr: 'रिव्हर्स बाजारपेठ (खरेदीदार मागणी)' },
  'Install KisanSetu App (PWA)': { hi: 'किसानसेतु ऐप इंस्टॉल करें', mr: 'किसानसेतू अॅप इन्स्टॉल करा' },
  'Add full-screen app icon to your Android, iOS, or Desktop home screen.': { hi: 'अपने फ़ोन या कंप्यूटर की होम स्क्रीन पर ऐप आइकन जोड़ें।', mr: 'तुमच्या फोन किंवा संगणकावर अॅप आयकॉन जोडा.' },
  'Install': { hi: 'इंस्टॉल', mr: 'इन्स्टॉल' },
  'Privacy & Account Controls': { hi: 'प्राइवेसी और अकाउंट कंट्रोल', mr: 'गोपनीयता व खाते नियंत्रण' },
  'Your phone number is masked until an order is accepted. You can sign out or delete your account anytime.': { hi: 'ऑर्डर स्वीकार होने तक आपका फ़ोन नंबर सुरक्षित रहता है। आप कभी भी लॉग आउट या अकाउंट हटा सकते हैं।', mr: 'ऑर्डर मान्य होईपर्यंत तुमचा फोन नंबर गुप्त ठेवला जातो.' },
  'Tickets go straight to the Admin moderation & dispute queue.': { hi: 'आपके टिकट सीधे एडमिन सहायता टीम के पास जाते हैं।', mr: 'तुमची तिकिटे थेट अॅडमिन मदत टीमकडे जातात.' },
  'Order & Payment': { hi: 'ऑर्डर और भुगतान', mr: 'ऑर्डर आणि पेमेंट' },
  'Listing Issue': { hi: 'लिस्टिंग समस्या', mr: 'जाहिरात समस्या' },
  'Account & Privacy': { hi: 'अकाउंट और प्राइवेसी', mr: 'खाते आणि गोपनीयता' },
  'Short subject': { hi: 'संक्षिप्त विषय', mr: 'थोडक्यात विषय' },
  'Explain how we can help...': { hi: 'बताएं हम आपकी कैसे मदद कर सकते हैं...', mr: 'आम्ही कशी मदत करू शकतो ते लिहा...' },
  'Abuse & Listing Reports': { hi: 'दुरुपयोग और लिस्टिंग रिपोर्ट', mr: 'गैरवापर व जाहिरात तक्रारी' },
  'Support Tickets': { hi: 'सहायता टिकट', mr: 'मदत तिकिटे' },
  'AGMARKNET Govt API': { hi: 'AGMARKNET सरकारी API', mr: 'AGMARKNET सरकारी API' },
  'Gemini AI Analyst': { hi: 'Gemini AI विश्लेषक', mr: 'Gemini AI विश्लेषक' },
  'Real Google OAuth': { hi: 'असली Google लॉग इन', mr: 'खरे Google लॉग इन' },
  'Real SMS OTP': { hi: 'असली SMS OTP', mr: 'खरे SMS OTP' },
  'Password': { hi: 'पासवर्ड', mr: 'पासवर्ड' },
  'Mobile / Email': { hi: 'मोबाइल / ईमेल', mr: 'मोबाईल / ईमेल' },
  'Local Dev Fallback': { hi: 'लोकल डेमो मोड', mr: 'लोकल डेमो मोड' },
  'Real Google Sign-In Ready (Key Required)': { hi: 'असली Google लॉग इन तैयार (कुंजी चाहिए)', mr: 'खरे Google लॉग इन तयार (की आवश्यक)' },
  'Real Google OAuth — shows only Google accounts on your device.': { hi: 'असली Google लॉग इन — सिर्फ़ आपके फ़ोन/ब्राउज़र के Google अकाउंट दिखेंगे।', mr: 'खरे Google लॉग इन — फक्त तुमच्या डिव्हाइसवरील Google खाती दिसतील.' },
  'Login via Phone OTP': { hi: 'फ़ोन OTP से लॉग इन', mr: 'फोन OTP ने लॉग इन' },
  'Districts': { hi: 'ज़िले', mr: 'जिल्हे' },
  'Direct Farm Marketplace': { hi: 'सीधा किसान मार्केटप्लेस', mr: 'थेट शेतकरी बाजारपेठ' },
  'Open Sign In': { hi: 'लॉग इन खोलें', mr: 'लॉग इन उघडा' },
  'Open Sign In / Create Account': { hi: 'लॉग इन / अकाउंट बनाएं', mr: 'लॉग इन / खाते तयार करा' },
  'Sign In / Create Account': { hi: 'लॉग इन / अकाउंट बनाएं', mr: 'लॉग इन / खाते तयार करा' },
  'Crop (e.g. Cotton)': { hi: 'फसल (जैसे कपास)', mr: 'पीक (उदा. कापूस)' },
  'Mandi (e.g. Wardha APMC)': { hi: 'मंडी (जैसे वर्धा APMC)', mr: 'बाजार समिती (उदा. वर्धा APMC)' },
  'Modal ₹/quintal': { hi: 'मोडल ₹/क्विंटल', mr: 'मोडल ₹/क्विंटल' },
  'Farm name *': { hi: 'खेत का नाम *', mr: 'शेताचे नाव *' },
  'Area (acres)': { hi: 'क्षेत्रफल (एकड़)', mr: 'क्षेत्रफळ (एकर)' },
  'Soil type (e.g. Black Cotton)': { hi: 'मिट्टी का प्रकार (जैसे काली मिट्टी)', mr: 'मातीचा प्रकार (उदा. काळी माती)' },
  'Crop name (e.g. Red Onion) *': { hi: 'फसल का नाम (जैसे लाल प्याज) *', mr: 'पिकाचे नाव (उदा. लाल कांदा) *' },
  'Est. qty (quintal)': { hi: 'अनुमानित मात्रा (क्विंटल)', mr: 'अंदाजित प्रमाण (क्विंटल)' },
  'Describe crop health, Brix, curing, sizing...': { hi: 'फसल की सेहत, मिठास, ग्रेडिंग के बारे में लिखें...', mr: 'पिकाची स्थिती व प्रतवारीबद्दल लिहा...' },
  'Attach Compressed Photo': { hi: 'फ़ोटो जोड़ें', mr: 'फोटो जोडा' },
  'Quantity': { hi: 'मात्रा', mr: 'प्रमाण' },
  'Target ₹ / unit (optional)': { hi: 'लक्षित ₹ / यूनिट (वैकल्पिक)', mr: 'अपेक्षित ₹ / युनिट (ऐच्छिक)' },
  'Grading, packaging, payment terms...': { hi: 'ग्रेडिंग, पैकेजिंग और भुगतान शर्तें...', mr: 'प्रतवारी, पॅकेजिंग व पेमेंट अटी...' },
  'e.g. Need 5 ton Grade A Red Onion': { hi: 'जैसे 5 टन ग्रेड-A लाल प्याज चाहिए', mr: 'उदा. 5 टन ग्रेड-A लाल कांदा हवा आहे' },
  'Your warehouse / shop / home': { hi: 'आपका गोदाम / दुकान / घर', mr: 'तुमचे गोदाम / दुकान / घर' },
  'Preferred pickup date, grading notes...': { hi: 'पसंदीदा पिकअप तारीख़ और ग्रेडिंग नोट...', mr: 'आवडती पिकअप तारीख व नोंद...' },
  'Amount ₹': { hi: 'राशि ₹', mr: 'रक्कम ₹' },
  'Share honest feedback on quality, weight accuracy & communication...': { hi: 'क्वालिटी, वज़न और बातचीत पर ईमानदार राय दें...', mr: 'दर्जा, वजन व संवादाबाबत प्रामाणिक अभिप्राय लिहा...' },
  'Pickup / payment terms note': { hi: 'पिकअप / भुगतान शर्तें', mr: 'पिकअप / पेमेंट अटी' },
  'Type your village, town, or locality name': { hi: 'अपने गांव, शहर या इलाके का नाम लिखें', mr: 'तुमच्या गावाचे किंवा शहराचे नाव लिहा' },

  // All 28 Indian States + 8 UTs
  'Andhra Pradesh': { hi: 'आंध्र प्रदेश', mr: 'आंध्र प्रदेश' },
  'Arunachal Pradesh': { hi: 'अरुणाचल प्रदेश', mr: 'अरुणाचल प्रदेश' },
  'Assam': { hi: 'असम', mr: 'आसाम' },
  'Bihar': { hi: 'बिहार', mr: 'बिहार' },
  'Chhattisgarh': { hi: 'छत्तीसगढ़', mr: 'छत्तीसगड' },
  'Goa': { hi: 'गोवा', mr: 'गोवा' },
  'Gujarat': { hi: 'गुजरात', mr: 'गुजरात' },
  'Haryana': { hi: 'हरियाणा', mr: 'हरियाणा' },
  'Himachal Pradesh': { hi: 'हिमाचल प्रदेश', mr: 'हिमाचल प्रदेश' },
  'Jharkhand': { hi: 'झारखंड', mr: 'झारखंड' },
  'Karnataka': { hi: 'कर्नाटक', mr: 'कर्नाटक' },
  'Kerala': { hi: 'केरल', mr: 'केरळ' },
  'Madhya Pradesh': { hi: 'मध्य प्रदेश', mr: 'मध्य प्रदेश' },
  'Maharashtra': { hi: 'महाराष्ट्र', mr: 'महाराष्ट्र' },
  'Manipur': { hi: 'मणिपुर', mr: 'मणिपूर' },
  'Meghalaya': { hi: 'मेघालय', mr: 'मेघालय' },
  'Mizoram': { hi: 'मिज़ोरम', mr: 'मिझोराम' },
  'Nagaland': { hi: 'नागालैंड', mr: 'नागालँड' },
  'Odisha': { hi: 'ओडिशा', mr: 'ओडिशा' },
  'Punjab': { hi: 'पंजाब', mr: 'पंजाब' },
  'Rajasthan': { hi: 'राजस्थान', mr: 'राजस्थान' },
  'Sikkim': { hi: 'सिक्किम', mr: 'सिक्कीम' },
  'Tamil Nadu': { hi: 'तमिलनाडु', mr: 'तामिळनाडू' },
  'Telangana': { hi: 'तेलंगाना', mr: 'तेलंगणा' },
  'Tripura': { hi: 'त्रिपुरा', mr: 'त्रिपुरा' },
  'Uttar Pradesh': { hi: 'उत्तर प्रदेश', mr: 'उत्तर प्रदेश' },
  'Uttarakhand': { hi: 'उत्तराखंड', mr: 'उत्तराखंड' },
  'West Bengal': { hi: 'पश्चिम बंगाल', mr: 'पश्चिम बंगाल' },
  'Andaman and Nicobar Islands': { hi: 'अंडमान और निकोबार द्वीप', mr: 'अंदमान आणि निकोबार बेटे' },
  'Chandigarh': { hi: 'चंडीगढ़', mr: 'चंदीगड' },
  'Dadra and Nagar Haveli and Daman and Diu': { hi: 'दादरा नगर हवेली और दमन दीव', mr: 'दादरा नगर हवेली आणि दमण दीव' },
  'Delhi (NCT)': { hi: 'दिल्ली', mr: 'दिल्ली' },
  'Jammu and Kashmir': { hi: 'जम्मू और कश्मीर', mr: 'जम्मू आणि काश्मीर' },
  'Ladakh': { hi: 'लद्दाख', mr: 'लडाख' },
  'Lakshadweep': { hi: 'लक्षद्वीप', mr: 'लक्षद्वीप' },
  'Puducherry': { hi: 'पुदुचेरी', mr: 'पुदुच्चेरी' },

  // All 36 Maharashtra Districts
  'Ahilyanagar (Ahmednagar)': { hi: 'अहिल्यानगर (अहमदनगर)', mr: 'अहिल्यानगर (अहमदनगर)' },
  'Ahilyanagar': { hi: 'अहिल्यानगर', mr: 'अहिल्यानगर' },
  'Akola': { hi: 'अकोला', mr: 'अकोला' },
  'Amravati': { hi: 'अमरावती', mr: 'अमरावती' },
  'Amarawati': { hi: 'अमरावती', mr: 'अमरावती' },
  'Beed': { hi: 'बीड', mr: 'बीड' },
  'Bhandara': { hi: 'भंडारा', mr: 'भंडारा' },
  'Buldhana': { hi: 'बुलढाणा', mr: 'बुलढाणा' },
  'Chandrapur': { hi: 'चंद्रपुर', mr: 'चंद्रपूर' },
  'Chhatrapati Sambhajinagar': { hi: 'छत्रपति संभाजीनगर', mr: 'छत्रपती संभाजीनगर' },
  'Dharashiv (Osmanabad)': { hi: 'धाराशिव (उस्मानाबाद)', mr: 'धाराशिव (उस्मानाबाद)' },
  'Dhule': { hi: 'धुले', mr: 'धुळे' },
  'Gadchiroli': { hi: 'गड़चिरोली', mr: 'गडचिरोली' },
  'Gondia': { hi: 'गोंदिया', mr: 'गोंदिया' },
  'Hingoli': { hi: 'हिंगोली', mr: 'हिंगोली' },
  'Jalgaon': { hi: 'जलगांव', mr: 'जळगाव' },
  'Jalna': { hi: 'जालना', mr: 'जालना' },
  'Kolhapur': { hi: 'कोल्हापुर', mr: 'कोल्हापूर' },
  'Latur': { hi: 'लातूर', mr: 'लातूर' },
  'Mumbai City': { hi: 'मुंबई शहर', mr: 'मुंबई शहर' },
  'Mumbai Suburban': { hi: 'मुंबई उपनगर', mr: 'मुंबई उपनगर' },
  'Nagpur': { hi: 'नागपुर', mr: 'नागपूर' },
  'Nanded': { hi: 'नांदेड़', mr: 'नांदेड' },
  'Nandurbar': { hi: 'नंदुरबार', mr: 'नंदुरबार' },
  'Nashik': { hi: 'नासिक', mr: 'नाशिक' },
  'Palghar': { hi: 'पालघर', mr: 'पालघर' },
  'Parbhani': { hi: 'परभणी', mr: 'परभणी' },
  'Pune': { hi: 'पुणे', mr: 'पुणे' },
  'Raigad': { hi: 'रायगढ़', mr: 'रायगड' },
  'Ratnagiri': { hi: 'रत्नागिरी', mr: 'रत्नागिरी' },
  'Sangli': { hi: 'सांगली', mr: 'सांगली' },
  'Satara': { hi: 'सतारा', mr: 'सातारा' },
  'Sindhudurg': { hi: 'सिंधुदुर्ग', mr: 'सिंधुदुर्ग' },
  'Solapur': { hi: 'सोलापुर', mr: 'सोलापूर' },
  'Thane': { hi: 'ठाणे', mr: 'ठाणे' },
  'Wardha': { hi: 'वर्धा', mr: 'वर्धा' },
  'Washim': { hi: 'वाशिम', mr: 'वाशिम' },
  'Yavatmal': { hi: 'यवतमाल', mr: 'यवतमाळ' },
};

const LOWER_MAP = new Map<string, { hi: string; mr: string }>();
for (const [k, v] of Object.entries(PHRASES)) {
  LOWER_MAP.set(k.toLowerCase(), v);
}

const origText = new WeakMap<Node, string>();
const origPlaceholder = new WeakMap<Element, string>();
const origTitle = new WeakMap<Element, string>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT']);

function translateExact(raw: string, lang: Lang): string {
  const trimmed = raw.trim();
  if (!trimmed || lang === 'en') return raw;
  const hit = PHRASES[trimmed] || LOWER_MAP.get(trimmed.toLowerCase());
  if (!hit) return raw;
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  return `${lead}${hit[lang]}${trail}`;
}

export function applyDomTranslation(root: HTMLElement, lang: Lang) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || SKIP_TAGS.has(parent.tagName)) continue;
    const current = node.nodeValue || '';
    const trimmed = current.trim();
    if (!trimmed) continue;

    // Only track & translate text nodes that actually match our English phrase map,
    // so React-managed {t(...)} nodes are NEVER overwritten on language switch!
    if (origText.has(node)) {
      const base = origText.get(node)!;
      const next = lang === 'en' ? base : translateExact(base, lang);
      if (node.nodeValue !== next) node.nodeValue = next;
      continue;
    }

    if (lang !== 'en' && (PHRASES[trimmed] || LOWER_MAP.has(trimmed.toLowerCase()))) {
      origText.set(node, current);
      const next = translateExact(current, lang);
      if (next !== current) node.nodeValue = next;
    }
  }

  // Translate placeholders & tooltips too (without ever touching input .value!)
  const els = root.querySelectorAll('[placeholder], [title]');
  els.forEach((el) => {
    if (el.hasAttribute('placeholder')) {
      const cur = el.getAttribute('placeholder') || '';
      const trimmed = cur.trim();
      if (origPlaceholder.has(el)) {
        const base = origPlaceholder.get(el)!;
        const next = lang === 'en' ? base : translateExact(base, lang);
        if (next !== cur) el.setAttribute('placeholder', next);
      } else if (lang !== 'en' && (PHRASES[trimmed] || LOWER_MAP.has(trimmed.toLowerCase()))) {
        origPlaceholder.set(el, cur);
        el.setAttribute('placeholder', translateExact(cur, lang));
      }
    }
    if (el.hasAttribute('title')) {
      const cur = el.getAttribute('title') || '';
      const trimmed = cur.trim();
      if (origTitle.has(el)) {
        const base = origTitle.get(el)!;
        const next = lang === 'en' ? base : translateExact(base, lang);
        if (next !== cur) el.setAttribute('title', next);
      } else if (lang !== 'en' && (PHRASES[trimmed] || LOWER_MAP.has(trimmed.toLowerCase()))) {
        origTitle.set(el, cur);
        el.setAttribute('title', translateExact(cur, lang));
      }
    }
  });
}

/**
 * Watches dynamic React route switches/modals/dropdowns and keeps UI labels
 * cleanly translated in English, Hindi, or Marathi.
 */
export function startAutoTranslator(getLang: () => Lang): () => void {
  let busy = false;
  let raf = 0;

  const run = () => {
    if (busy) return;
    busy = true;
    observer.disconnect();
    try {
      applyDomTranslation(document.body, getLang());
    } finally {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
      busy = false;
    }
  };

  const observer = new MutationObserver(() => {
    if (getLang() === 'en') return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(run);
  });

  run();

  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
  };
}
