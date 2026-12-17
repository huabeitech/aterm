#import <LocalAuthentication/LocalAuthentication.h>

// Returned retained for use by the Keychain query on the calling Go thread.
CFTypeRef atermSilentAuthenticationContext(void) {
    LAContext *context = [[LAContext alloc] init];
    context.interactionNotAllowed = YES;
    return (__bridge CFTypeRef)context;
}
