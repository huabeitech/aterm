package platform

/*
#cgo LDFLAGS: -framework CoreFoundation
#include <CoreFoundation/CoreFoundation.h>

static Boolean atermReadLanguage(CFArrayRef languages, CFIndex index, char *buffer, CFIndex size) {
	return CFStringGetCString(CFArrayGetValueAtIndex(languages, index), buffer, size, kCFStringEncodingUTF8);
}
*/
import "C"

func PreferredLanguages() []string {
	languages := C.CFLocaleCopyPreferredLanguages()
	if languages == 0 {
		return nil
	}
	defer C.CFRelease(C.CFTypeRef(languages))
	count := C.CFArrayGetCount(languages)
	result := make([]string, 0, int(count))
	for index := C.CFIndex(0); index < count; index++ {
		var buffer [256]C.char
		if C.atermReadLanguage(languages, index, &buffer[0], C.CFIndex(len(buffer))) != 0 {
			result = append(result, C.GoString(&buffer[0]))
		}
	}
	return result
}
