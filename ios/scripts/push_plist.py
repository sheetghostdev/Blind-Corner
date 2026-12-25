"""Only for a build with notifications (IOS_PUSH=1), run by prepare.sh. Writes, for this build only:
  ios/Push/GoogleService-Info.plist   from the variable IOS_FIREBASE_PLIST (the text of the file from the Firebase console, or that text in base64);
                                      with IOS_PUSH_TEST=1 made-up values, to see whether it compiles
  ios/Push/Info.plist                 the app's Info.plist plus three Firebase switches
  ios/BlindCorner/PrivacyInfo.xcprivacy   plus "Device ID", because our service then keeps an id for the phone"""
import base64, os, plistlib, re, sys
IOS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUNDLE = 'com.sheetghost.blindcorner'

def stop(why):
    sys.exit('ERROR: ' + why)

def firebase():
    if os.environ.get('IOS_PUSH_TEST') == '1':
        return {'GOOGLE_APP_ID': '1:123456789012:ios:0123456789abcdef', 'GCM_SENDER_ID': '123456789012', 'API_KEY': 'A' * 39, 'PROJECT_ID': 'made-up', 'BUNDLE_ID': BUNDLE}
    t = os.environ.get('IOS_FIREBASE_PLIST', '').strip()
    if not t:
        stop('IOS_PUSH is 1 but the variable IOS_FIREBASE_PLIST is empty. See PUSH.md.')
    try:
        raw = t.encode() if t.startswith('<') else base64.b64decode(re.sub(r'\s', '', t), validate=True)
        d = plistlib.loads(raw)
    except Exception:
        stop('IOS_FIREBASE_PLIST is not the text of a GoogleService-Info.plist. Copy the whole file, from <?xml to </plist>.')
    if d.get('BUNDLE_ID') != BUNDLE:
        stop('that GoogleService-Info.plist belongs to another app: it must be ' + BUNDLE)
    if not re.fullmatch(r'1:\d+:ios:[0-9a-f]+', str(d.get('GOOGLE_APP_ID', ''))) or not all(d.get(k) for k in ('GCM_SENDER_ID', 'API_KEY', 'PROJECT_ID')):
        stop('that GoogleService-Info.plist is not complete. Download it again.')
    return d

def write(path, d):
    with open(os.path.join(IOS, path), 'wb') as f:
        plistlib.dump(d, f, sort_keys=False)

def read(path):
    with open(os.path.join(IOS, path), 'rb') as f:
        return plistlib.load(f)

write('Push/GoogleService-Info.plist', firebase())
info = read('BlindCorner/Info.plist')
info.update(FirebaseMessagingInstallationIdEnabled=True,   # phones are addressed by installation id
            FirebaseMessagingAutoInitEnabled=False,        # nothing is registered before the player says yes
            FirebaseAppDelegateProxyEnabled=False)         # AppDelegate hands over the Apple token itself
write('Push/Info.plist', info)
priv = read('BlindCorner/PrivacyInfo.xcprivacy')
kind = 'NSPrivacyCollectedDataTypeDeviceID'
if not any(x.get('NSPrivacyCollectedDataType') == kind for x in priv['NSPrivacyCollectedDataTypes']):
    priv['NSPrivacyCollectedDataTypes'].append({'NSPrivacyCollectedDataType': kind, 'NSPrivacyCollectedDataTypeLinked': True, 'NSPrivacyCollectedDataTypeTracking': False,
                                                'NSPrivacyCollectedDataTypePurposes': ['NSPrivacyCollectedDataTypePurposeAppFunctionality']})
    write('BlindCorner/PrivacyInfo.xcprivacy', priv)
print('Notifications: Firebase values and switches are in place' + (' (made-up values, only to compile)' if os.environ.get('IOS_PUSH_TEST') == '1' else ''))
