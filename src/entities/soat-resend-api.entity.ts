export interface ResendPolicyRequest {
    plate: string;
    recipientEmail: string;
}

export interface PolicyData {
    policyNumber: string;
    startDate: string;
    endDate: string;
    status: string;
    saleId: number;
}

export interface ClientData {
    fullName: string;
    documentType: string;
    documentNumber: string;
    email: string;
}

export interface ResendPolicyData {
    plate: string;
    policyNumber: string;
    recipientEmail: string;
    attachmentName: string;
}

export interface ResendPolicyResponse {
    success: boolean;
    message: string;
    data: ResendPolicyData;
}

export interface ErrorDetail {
    code: string;
    message: string;
}

export interface ErrorResponse {
    success: boolean;
    error: ErrorDetail;
}
